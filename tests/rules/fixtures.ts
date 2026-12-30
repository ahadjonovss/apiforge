import { readFileSync } from 'node:fs'
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, setDoc } from 'firebase/firestore'

export const WS = 'ws1'
export const OPEN_COLLECTION = 'colA'
export const OTHER_COLLECTION = 'colB'

export type Level = 'viewer' | 'editor' | 'admin'

export interface Grant {
  role: Level
  addedAt: number
  addedBy: string
}

export function grant(role: Level): Grant {
  return { role, addedAt: 1, addedBy: 'owner' }
}

const RANK: Record<Level, number> = { viewer: 1, editor: 2, admin: 3 }

export function buildAccessIndex(access: Record<string, Grant>) {
  const index: Record<Level, string[]> = { viewer: [], editor: [], admin: [] }
  for (const [key, value] of Object.entries(access)) {
    for (const level of ['viewer', 'editor', 'admin'] as Level[]) {
      if (RANK[value.role] >= RANK[level]) index[level].push(key)
    }
  }
  return index
}

export function buildReaders(
  access: Record<string, Grant>,
  visibility: string,
  orgMemberIds: string[] = [],
) {
  if (visibility !== 'restricted') return ['all']
  const tokens = new Set<string>()
  for (const key of Object.keys(access)) {
    if (key.startsWith('user:')) tokens.add(key)
  }
  for (const uid of orgMemberIds) tokens.add(`user:${uid}`)
  return [...tokens].sort()
}

export function collectionDoc(
  access: Record<string, Grant>,
  extra: { visibility?: string; orgId?: string; orgMemberIds?: string[] } & object = {},
) {
  const { orgMemberIds = [], ...rest } = extra as { orgMemberIds?: string[] } & Record<string, unknown>
  const visibility = (rest.visibility as string) ?? 'all'
  return {
    name: 'Collection',
    baseUrl: '',
    docs: '',
    variables: [],
    access,
    accessIndex: buildAccessIndex(access),
    readers: buildReaders(access, visibility, orgMemberIds),
    createdAt: 1,
    updatedAt: 1,
    ...rest,
  }
}

export const ORG = 'org1'
export const ORG_COLLECTION = 'colOrg'

export function viewerTokens(uid: string) {
  return ['all', `user:${uid}`]
}

export const USERS = {
  owner: { role: 'owner' as const },
  admin: { role: 'admin' as const },
  plain: { role: 'member' as const },
  viewerUser: { role: 'member' as const },
  editorUser: { role: 'member' as const },
  adminUser: { role: 'member' as const },
  viewerTeam: { role: 'member' as const },
  editorTeam: { role: 'member' as const },
  adminTeam: { role: 'member' as const },
  backend: { role: 'member' as const },
  orgLead: { role: 'member' as const },
  orgMember: { role: 'member' as const },
}

export type UserId = keyof typeof USERS

export async function createEnv(): Promise<RulesTestEnvironment> {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8180').split(':')
  return initializeTestEnvironment({
    projectId: 'demo-rules-test',
    firestore: {
      host,
      port: Number(port),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  })
}

export type Mode = 'strict' | 'legacy'

export async function seed(env: RulesTestEnvironment, mode: Mode = 'strict') {
  const flag = mode === 'strict' ? { permissions: 'strict' } : {}
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const memberIds = [...Object.keys(USERS)]
    await setDoc(doc(db, 'workspaces', WS), { name: 'WS', ownerId: 'owner', memberIds, ...flag })

    for (const [uid, spec] of Object.entries(USERS)) {
      await setDoc(doc(db, 'workspaces', WS, 'members', uid), {
        email: `${uid}@x.test`,
        role: spec.role,
      })
    }

    const accessA: Record<string, Grant> = {
      'user:viewerUser': grant('viewer'),
      'user:editorUser': grant('editor'),
      'user:adminUser': grant('admin'),
      'user:viewerTeam': grant('viewer'),
      'user:editorTeam': grant('editor'),
      'user:adminTeam': grant('admin'),
      'user:backend': grant('editor'),
    }
    await setDoc(doc(db, 'workspaces', WS, 'collections', OPEN_COLLECTION), collectionDoc(accessA, flag))

    const accessB: Record<string, Grant> = { 'user:adminUser': grant('viewer') }
    await setDoc(doc(db, 'workspaces', WS, 'collections', OTHER_COLLECTION), collectionDoc(accessB, flag))

    for (const cid of [OPEN_COLLECTION, OTHER_COLLECTION]) {
      await setDoc(doc(db, 'workspaces', WS, 'collections', cid, 'folders', 'f1'), {
        name: 'Folder',
        parentId: null,
        order: 0,
      })
      await setDoc(doc(db, 'workspaces', WS, 'collections', cid, 'endpoints', 'e1'), {
        name: 'Endpoint',
        url: '',
      })
    }

    await setDoc(doc(db, 'workspaces', WS, 'organizations', ORG), {
      name: 'Backend',
      description: '',
      members: { orgLead: 'lead', orgMember: 'member' },
      createdAt: 1,
      updatedAt: 1,
    })

    const orgAccess: Record<string, Grant> = { [`org:${ORG}`]: grant('editor') }
    await setDoc(
      doc(db, 'workspaces', WS, 'collections', ORG_COLLECTION),
      collectionDoc(orgAccess, {
        ...flag,
        orgId: ORG,
        visibility: 'restricted',
        orgMemberIds: ['orgLead', 'orgMember'],
      }),
    )
    await setDoc(doc(db, 'workspaces', WS, 'collections', ORG_COLLECTION, 'endpoints', 'e1'), {
      name: 'Endpoint',
      url: '',
    })
    await setDoc(doc(db, 'workspaces', WS, 'collections', ORG_COLLECTION, 'folders', 'f1'), {
      name: 'Folder',
      parentId: null,
      order: 0,
    })

    await setDoc(doc(db, 'workspaces', WS, 'environments', 'env1'), {
      name: 'Env',
      variables: [{ key: 'token', value: 'secret', secret: true }],
    })
  })
}
