import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { deleteDoc, deleteField, doc, getDoc, getDocs, collection, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import {
  OPEN_COLLECTION,
  OTHER_COLLECTION,
  USERS,
  WS,
  buildAccessIndex,
  collectionDoc,
  createEnv,
  grant,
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

type Actor = UserId | 'outsider' | 'anon'

function dbOf(actor: Actor) {
  if (actor === 'anon') return env.unauthenticatedContext().firestore()
  return env.authenticatedContext(actor, { email: `${actor}@x.test` }).firestore()
}

const col = (cid = OPEN_COLLECTION) => ['workspaces', WS, 'collections', cid] as const

interface Row {
  actor: Actor
  read: boolean
  editContent: boolean
  editVariables: boolean
  editSettings: boolean
  changeAccess: boolean
  deleteCollection: boolean
}

const none = { editContent: false, editVariables: false, editSettings: false, changeAccess: false, deleteCollection: false }
const viewerRow = { read: true, ...none }
const editorRow = { read: true, editContent: true, editVariables: true, editSettings: false, changeAccess: false, deleteCollection: false }
const adminRow = { read: true, editContent: true, editVariables: true, editSettings: true, changeAccess: true, deleteCollection: true }

const ROWS: Row[] = [
  { actor: 'owner', ...adminRow },
  { actor: 'admin', ...adminRow },
  { actor: 'plain', ...viewerRow },
  { actor: 'viewerUser', ...viewerRow },
  { actor: 'editorUser', ...editorRow },
  { actor: 'adminUser', ...adminRow },
  { actor: 'viewerTeam', ...viewerRow },
  { actor: 'editorTeam', ...editorRow },
  { actor: 'adminTeam', ...adminRow },
  { actor: 'orgLead', ...viewerRow },
  { actor: 'orgMember', ...viewerRow },
  { actor: 'outsider', read: false, ...none },
  { actor: 'anon', read: false, ...none },
]

function verdict(allowed: boolean, promise: Promise<unknown>) {
  return allowed ? assertSucceeds(promise) : assertFails(promise)
}

describe.each(ROWS)('strict, роль: $actor', (row) => {
  const db = () => dbOf(row.actor)

  test('читает коллекцию', () =>
    verdict(row.read, getDoc(doc(db(), ...col()))))

  test('список коллекций без фильтра: только админы пространства', () => {
    const elevated = row.actor === 'owner' || row.actor === 'admin'
    return verdict(elevated, getDocs(collection(db(), 'workspaces', WS, 'collections')))
  })

  test('список коллекций по readers доступен любому участнику', () => {
    const member = row.actor !== 'outsider' && row.actor !== 'anon'
    return verdict(
      member,
      getDocs(
        query(
          collection(db(), 'workspaces', WS, 'collections'),
          where('readers', 'array-contains-any', viewerTokens(row.actor)),
        ),
      ),
    )
  })

  test('читает папки и запросы', async () => {
    await verdict(row.read, getDoc(doc(db(), ...col(), 'folders', 'f1')))
    await verdict(row.read, getDoc(doc(db(), ...col(), 'endpoints', 'e1')))
  })

  test('создаёт и правит папку', async () => {
    await verdict(row.editContent, setDoc(doc(db(), ...col(), 'folders', 'new'), { name: 'n', parentId: null, order: 1 }))
    await verdict(row.editContent, updateDoc(doc(db(), ...col(), 'folders', 'f1'), { name: 'renamed' }))
  })

  test('удаляет папку', () =>
    verdict(row.editContent, deleteDoc(doc(db(), ...col(), 'folders', 'f1'))))

  test('создаёт и правит запрос', async () => {
    await verdict(row.editContent, setDoc(doc(db(), ...col(), 'endpoints', 'new'), { name: 'n', url: '' }))
    await verdict(row.editContent, updateDoc(doc(db(), ...col(), 'endpoints', 'e1'), { name: 'renamed' }))
  })

  test('удаляет запрос', () =>
    verdict(row.editContent, deleteDoc(doc(db(), ...col(), 'endpoints', 'e1'))))

  test('меняет переменные и документацию коллекции', () =>
    verdict(row.editVariables, updateDoc(doc(db(), ...col()), { variables: [{ key: 'a', value: 'b' }], docs: 'text', updatedAt: 5 })))

  test('меняет настройки коллекции', () =>
    verdict(row.editSettings, updateDoc(doc(db(), ...col()), { baseUrl: 'https://x.test', updatedAt: 5 })))

  test('меняет доступ к коллекции', () => {
    const access = { 'user:plain': grant('admin') }
    return verdict(
      row.changeAccess,
      updateDoc(doc(db(), ...col()), { access, accessIndex: buildAccessIndex(access) }),
    )
  })

  test('удаляет коллекцию', () =>
    verdict(row.deleteCollection, deleteDoc(doc(db(), ...col()))))

  test('читает окружения', () =>
    verdict(row.read, getDoc(doc(db(), 'workspaces', WS, 'environments', 'env1'))))

  test('пишет окружение', async () => {
    const allowed = row.actor === 'owner' || row.actor === 'admin'
    await verdict(allowed, setDoc(doc(db(), 'workspaces', WS, 'environments', 'new'), { name: 'n', variables: [] }))
    await verdict(allowed, updateDoc(doc(db(), 'workspaces', WS, 'environments', 'env1'), { name: 'renamed' }))
    await verdict(allowed, deleteDoc(doc(db(), 'workspaces', WS, 'environments', 'env1')))
  })

  test('создаёт коллекцию', () => {
    const isMember = row.actor !== 'outsider' && row.actor !== 'anon'
    return verdict(isMember, setDoc(doc(db(), ...col('fresh')), collectionDoc({ [`user:${row.actor}`]: grant('admin') }, { permissions: 'strict' })))
  })
})

describe('создатель коллекции', () => {
  test('участник создаёт коллекцию и получает на неё admin', async () => {
    const db = dbOf('plain')
    const access = { 'user:plain': grant('admin') }
    await assertSucceeds(setDoc(doc(db, ...col('mine')), collectionDoc(access, { permissions: 'strict' })))
    await assertSucceeds(setDoc(doc(db, ...col('mine'), 'endpoints', 'e'), { name: 'n', url: '' }))
    await assertSucceeds(updateDoc(doc(db, ...col('mine')), { baseUrl: 'https://x.test' }))
    await assertSucceeds(deleteDoc(doc(db, ...col('mine'))))
  })

  test('участник создаёт коллекцию без доступа: пишет в неё нельзя', async () => {
    const db = dbOf('plain')
    await assertSucceeds(setDoc(doc(db, ...col('bare')), collectionDoc({}, { permissions: 'strict' })))
    await assertFails(setDoc(doc(db, ...col('bare'), 'endpoints', 'e'), { name: 'n', url: '' }))
  })
})

describe('снятие доступа', () => {
  test('удалённая запись access перестаёт давать права после обновления индекса', async () => {
    const admin = dbOf('adminUser')
    const access = { 'user:adminUser': grant('admin') }
    await assertSucceeds(
      updateDoc(doc(admin, ...col()), { access, accessIndex: buildAccessIndex(access) }),
    )
    await assertFails(setDoc(doc(dbOf('editorUser'), ...col(), 'folders', 'x'), { name: 'n', parentId: null, order: 1 }))
  })

  test('точечное удаление ключа доступа через FieldPath и deleteField работает для админа', async () => {
    const admin = dbOf('adminUser')
    await assertSucceeds(
      updateDoc(doc(admin, ...col()), {
        'access.user:viewerUser': deleteField(),
        'accessIndex.viewer': [],
      }),
    )
  })
})

describe('доступ только к одной коллекции', () => {
  test('пишет в коллекцию, где группа в access', async () => {
    const db = dbOf('backend')
    await assertSucceeds(setDoc(doc(db, ...col(OPEN_COLLECTION), 'endpoints', 'be'), { name: 'n', url: '' }))
    await assertSucceeds(setDoc(doc(db, ...col(OPEN_COLLECTION), 'folders', 'bf'), { name: 'n', parentId: null, order: 1 }))
  })

  test('не пишет в другую коллекцию, но читает её', async () => {
    const db = dbOf('backend')
    await assertFails(setDoc(doc(db, ...col(OTHER_COLLECTION), 'endpoints', 'be'), { name: 'n', url: '' }))
    await assertFails(setDoc(doc(db, ...col(OTHER_COLLECTION), 'folders', 'bf'), { name: 'n', parentId: null, order: 1 }))
    await assertFails(deleteDoc(doc(db, ...col(OTHER_COLLECTION), 'endpoints', 'e1')))
    await assertFails(updateDoc(doc(db, ...col(OTHER_COLLECTION)), { baseUrl: 'x' }))
    await assertSucceeds(getDoc(doc(db, ...col(OTHER_COLLECTION))))
  })
})

describe('видимость restricted', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), ...col(OTHER_COLLECTION)), { visibility: 'restricted' })
    })
  })

  test('участник без доступа не читает коллекцию, папки и запросы', async () => {
    const db = dbOf('plain')
    await assertFails(getDoc(doc(db, ...col(OTHER_COLLECTION))))
    await assertFails(getDoc(doc(db, ...col(OTHER_COLLECTION), 'folders', 'f1')))
    await assertFails(getDoc(doc(db, ...col(OTHER_COLLECTION), 'endpoints', 'e1')))
  })

  test('читатель и админ пространства читают', async () => {
    await assertSucceeds(getDoc(doc(dbOf('adminUser'), ...col(OTHER_COLLECTION))))
    await assertSucceeds(getDoc(doc(dbOf('admin'), ...col(OTHER_COLLECTION), 'folders', 'f1')))
  })
})

describe('режим коллекции', () => {
  test('админ коллекции не возвращает strict в legacy', async () => {
    await assertFails(updateDoc(doc(dbOf('adminUser'), ...col()), { permissions: 'legacy' }))
  })

  test('админ коллекции не снимает restricted', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), ...col()), { visibility: 'restricted' })
    })
    await assertFails(updateDoc(doc(dbOf('adminUser'), ...col()), { visibility: 'all' }))
    await assertSucceeds(updateDoc(doc(dbOf('admin'), ...col()), { visibility: 'all' }))
  })

  test('админ пространства меняет режим', async () => {
    await assertSucceeds(updateDoc(doc(dbOf('admin'), ...col()), { permissions: 'legacy' }))
  })

  test('админ коллекции по-прежнему правит доступ и настройки', async () => {
    await assertSucceeds(
      updateDoc(doc(dbOf('adminUser'), ...col()), { baseUrl: 'https://x.test' }),
    )
  })
})

describe('существующие защиты не ослаблены', () => {
  test('участник не меняет роль другого участника', async () => {
    await assertFails(updateDoc(doc(dbOf('plain'), 'workspaces', WS, 'members', 'viewerUser'), { role: 'admin' }))
  })

  test('участник не меняет memberIds пространства', async () => {
    await assertFails(updateDoc(doc(dbOf('plain'), 'workspaces', WS), { memberIds: ['plain'] }))
  })

  test('никто не пишет в удалённую коллекцию команд', async () => {
    await assertFails(setDoc(doc(dbOf('admin'), 'workspaces', WS, 'teams', 't1'), { name: 'x', members: {} }))
  })
})

test('матрица не пуста', () => {
  expect(Object.keys(USERS).length).toBeGreaterThan(5)
})
