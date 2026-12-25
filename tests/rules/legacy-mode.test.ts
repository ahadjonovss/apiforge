import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest'
import {
  OPEN_COLLECTION,
  USERS,
  WS,
  buildAccessIndex,
  createEnv,
  grant,
  seed,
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
  await seed(env, 'legacy')
})

function dbOf(actor: UserId | 'outsider' | 'anon') {
  if (actor === 'anon') return env.unauthenticatedContext().firestore()
  return env.authenticatedContext(actor, { email: `${actor}@x.test` }).firestore()
}

const col = (cid = OPEN_COLLECTION) => ['workspaces', WS, 'collections', cid] as const
const MEMBERS = Object.keys(USERS) as UserId[]
const MANAGERS: UserId[] = ['owner', 'admin']
const PLAIN = MEMBERS.filter((id) => !MANAGERS.includes(id))

describe('legacy: коллекция без поля permissions', () => {
  test.each(MEMBERS)('%s читает и пишет папки, запросы, переменные и настройки', async (actor) => {
    const db = dbOf(actor)
    await assertSucceeds(getDoc(doc(db, ...col())))
    await assertSucceeds(setDoc(doc(db, ...col(), 'folders', `f-${actor}`), { name: 'n', parentId: null, order: 1 }))
    await assertSucceeds(setDoc(doc(db, ...col(), 'endpoints', `e-${actor}`), { name: 'n', url: '' }))
    await assertSucceeds(deleteDoc(doc(db, ...col(), 'endpoints', `e-${actor}`)))
    await assertSucceeds(updateDoc(doc(db, ...col()), { variables: [], baseUrl: 'https://x.test', updatedAt: 3 }))
  })

  test.each(MEMBERS)('%s создаёт коллекцию', (actor) =>
    assertSucceeds(setDoc(doc(dbOf(actor), ...col('fresh')), { name: 'n', access: {}, createdAt: 1 })))

  test.each(['outsider', 'anon'] as const)('%s ничего не читает и не пишет', async (actor) => {
    const db = dbOf(actor)
    await assertFails(getDoc(doc(db, ...col())))
    await assertFails(setDoc(doc(db, ...col(), 'endpoints', 'x'), { name: 'n', url: '' }))
    await assertFails(setDoc(doc(db, 'workspaces', WS, 'environments', 'x'), { name: 'n', variables: [] }))
  })

  test.each(MEMBERS)('%s пишет окружение', (actor) =>
    assertSucceeds(setDoc(doc(dbOf(actor), 'workspaces', WS, 'environments', 'env1'), { name: 'n', variables: [] })))

  test.each(MANAGERS)('%s меняет access и удаляет коллекцию', async (actor) => {
    const access = { 'user:plain': grant('admin') }
    await assertSucceeds(updateDoc(doc(dbOf(actor), ...col()), { access, accessIndex: buildAccessIndex(access) }))
    await assertSucceeds(deleteDoc(doc(dbOf(actor), ...col())))
  })

  test.each(PLAIN)('%s не меняет access и не удаляет коллекцию', async (actor) => {
    const access = { [`user:${actor}`]: grant('admin') }
    await assertFails(updateDoc(doc(dbOf(actor), ...col()), { access, accessIndex: buildAccessIndex(access) }))
    await assertFails(deleteDoc(doc(dbOf(actor), ...col())))
  })

  test.each(PLAIN)('%s не подделывает accessIndex и не включает strict', async (actor) => {
    await assertFails(updateDoc(doc(dbOf(actor), ...col()), { accessIndex: { viewer: [], editor: [`user:${actor}`], admin: [`user:${actor}`] } }))
    await assertFails(updateDoc(doc(dbOf(actor), ...col()), { permissions: 'strict' }))
  })

  test.each(MANAGERS)('%s включает strict, после чего правила действуют', async (actor) => {
    await assertSucceeds(updateDoc(doc(dbOf(actor), ...col()), { permissions: 'strict' }))
    await assertFails(setDoc(doc(dbOf('plain'), ...col(), 'endpoints', 'x'), { name: 'n', url: '' }))
    await assertSucceeds(setDoc(doc(dbOf('editorUser'), ...col(), 'endpoints', 'x'), { name: 'n', url: '' }))
  })

  test('strict на одной коллекции не влияет на соседнюю legacy', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), ...col()), { permissions: 'strict' })
    })
    await assertFails(setDoc(doc(dbOf('plain'), ...col(), 'endpoints', 'x'), { name: 'n', url: '' }))
    await assertSucceeds(setDoc(doc(dbOf('plain'), ...col('colB'), 'endpoints', 'x'), { name: 'n', url: '' }))
  })
})

describe('legacy: пространство без permissions', () => {
  test.each(PLAIN)('%s не включает строгий режим пространства', (actor) =>
    assertFails(updateDoc(doc(dbOf(actor), 'workspaces', WS), { permissions: 'strict' })))

  test('admin включает строгий режим: окружения только для админов', async () => {
    await assertSucceeds(updateDoc(doc(dbOf('admin'), 'workspaces', WS), { permissions: 'strict' }))
    await assertFails(setDoc(doc(dbOf('plain'), 'workspaces', WS, 'environments', 'env1'), { name: 'n', variables: [] }))
    await assertSucceeds(setDoc(doc(dbOf('admin'), 'workspaces', WS, 'environments', 'env1'), { name: 'n', variables: [] }))
  })
})

describe('операции MCP-сервера (api/_mcp-tools.ts) в strict', () => {
  beforeEach(async () => {
    await seed(env, 'strict')
  })

  test('editor: create_endpoint, update_endpoint, create_folder, set_collection_variables', async () => {
    const db = dbOf('editorUser')
    await assertSucceeds(setDoc(doc(db, ...col(), 'endpoints', 'm1'), { name: 'n', url: '', createdAt: 1 }, { merge: true }))
    await assertSucceeds(updateDoc(doc(db, ...col(), 'endpoints', 'e1'), { url: '/x', updatedAt: 2 }))
    await assertSucceeds(setDoc(doc(db, ...col(), 'folders', 'm2'), { name: 'n', parentId: null, order: 1 }))
    await assertSucceeds(updateDoc(doc(db, ...col()), { variables: [{ key: 'a', value: 'b' }], updatedAt: 2 }))
  })

  test('viewer: чтение проходит, запись отклоняется', async () => {
    const db = dbOf('viewerUser')
    await assertSucceeds(getDoc(doc(db, ...col(), 'endpoints', 'e1')))
    await assertFails(setDoc(doc(db, ...col(), 'endpoints', 'm1'), { name: 'n', url: '' }, { merge: true }))
    await assertFails(updateDoc(doc(db, ...col()), { variables: [], updatedAt: 2 }))
  })

  test('set_environment_variables: только owner и admin', async () => {
    await assertFails(updateDoc(doc(dbOf('editorUser'), 'workspaces', WS, 'environments', 'env1'), { variables: [], updatedAt: 2 }))
    await assertSucceeds(updateDoc(doc(dbOf('admin'), 'workspaces', WS, 'environments', 'env1'), { variables: [], updatedAt: 2 }))
  })
})
