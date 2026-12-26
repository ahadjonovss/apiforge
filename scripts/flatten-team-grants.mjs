const RANK = { viewer: 1, editor: 2, admin: 3 }
const LEVELS = ['viewer', 'editor', 'admin']

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue
    out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true'
  }
  return out
}

function fromValue(value) {
  if (!value || typeof value !== 'object') return null
  if ('stringValue' in value) return value.stringValue
  if ('integerValue' in value) return Number(value.integerValue)
  if ('doubleValue' in value) return value.doubleValue
  if ('booleanValue' in value) return value.booleanValue
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(fromValue)
  if ('mapValue' in value) return fromFields(value.mapValue.fields ?? {})
  return null
}

function fromFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, fromValue(value)]))
}

function toValue(input) {
  if (typeof input === 'string') return { stringValue: input }
  if (typeof input === 'boolean') return { booleanValue: input }
  if (typeof input === 'number') {
    return Number.isInteger(input) ? { integerValue: String(input) } : { doubleValue: input }
  }
  if (Array.isArray(input)) return { arrayValue: { values: input.map(toValue) } }
  if (input && typeof input === 'object') {
    return { mapValue: { fields: toFields(input) } }
  }
  return { nullValue: null }
}

function toFields(input) {
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, toValue(value)]))
}

export function teamMembership(team) {
  if (team.members && typeof team.members === 'object') return Object.keys(team.members)
  return Array.isArray(team.memberIds) ? team.memberIds : []
}

export function flattenAccess(access, membersByTeam, dropTeams = false) {
  const next = {}

  for (const [key, grant] of Object.entries(access)) {
    if (key.startsWith('user:')) next[key] = grant
    else if (!dropTeams) next[key] = grant
  }

  for (const [key, grant] of Object.entries(access)) {
    if (!key.startsWith('team:')) continue
    for (const uid of membersByTeam.get(key.slice(5)) ?? []) {
      const userKey = `user:${uid}`
      const existing = next[userKey]
      if (existing && (RANK[existing.role] ?? 0) >= (RANK[grant.role] ?? 0)) continue
      next[userKey] = {
        role: grant.role,
        addedAt: existing?.addedAt ?? grant.addedAt ?? Date.now(),
        addedBy: existing?.addedBy ?? grant.addedBy ?? '',
      }
    }
  }

  return next
}

export function buildAccessIndex(access) {
  const index = { viewer: [], editor: [], admin: [] }
  for (const [key, grant] of Object.entries(access)) {
    for (const level of LEVELS) {
      if ((RANK[grant.role] ?? 0) >= RANK[level]) index[level].push(key)
    }
  }
  return index
}

export function planWorkspace({ teams, collections, dropTeams = false }) {
  const membersByTeam = new Map(teams.map((team) => [team.id, teamMembership(team.data)]))

  return collections
    .map((entry) => {
      const access = entry.data.access ?? {}
      const teamKeys = Object.keys(access).filter((key) => key.startsWith('team:'))
      if (teamKeys.length === 0) return null

      const before = new Set(Object.keys(access).filter((key) => key.startsWith('user:')))
      const after = flattenAccess(access, membersByTeam, dropTeams)
      const added = Object.keys(after).filter(
        (key) => key.startsWith('user:') && !before.has(key),
      )
      const orphanTeams = teamKeys.filter((key) => !membersByTeam.has(key.slice(5)))

      if (added.length === 0 && !dropTeams) return null

      return {
        id: entry.id,
        name: entry.data.name ?? '',
        teamKeys,
        orphanTeams,
        added,
        access: after,
        accessIndex: buildAccessIndex(after),
      }
    })
    .filter((entry) => entry !== null)
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const project = args.project
  if (!project) {
    console.error(
      'usage: node scripts/flatten-team-grants.mjs --project <id> [--workspace <id>] [--apply] [--drop-teams]',
    )
    console.error(
      'auth: FIRESTORE_EMULATOR_HOST (emulator) or FIRESTORE_ACCESS_TOKEN (gcloud auth print-access-token)',
    )
    process.exit(2)
  }

  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  const token = emulator ? 'owner' : process.env.FIRESTORE_ACCESS_TOKEN
  if (!token) {
    console.error('FIRESTORE_ACCESS_TOKEN is not set')
    process.exit(2)
  }

  const base = `${emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`
  const headers = { authorization: `Bearer ${token}` }

  async function list(path) {
    const docs = []
    let pageToken = ''
    do {
      const url = `${base}/${path}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`
      const response = await fetch(url, { headers })
      if (!response.ok) {
        throw new Error(`GET ${path}: ${response.status} ${(await response.text()).slice(0, 200)}`)
      }
      const body = await response.json()
      for (const raw of body.documents ?? []) {
        docs.push({ id: raw.name.split('/').pop(), data: fromFields(raw.fields ?? {}) })
      }
      pageToken = body.nextPageToken ?? ''
    } while (pageToken)
    return docs
  }

  async function patch(path, fields, mask) {
    const query = mask.map((field) => `updateMask.fieldPaths=${field}`).join('&')
    const response = await fetch(`${base}/${path}?${query}`, {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ fields: toFields(fields) }),
    })
    if (!response.ok) {
      throw new Error(`PATCH ${path}: ${response.status} ${(await response.text()).slice(0, 200)}`)
    }
  }

  const workspaces = args.workspace
    ? [{ id: args.workspace }]
    : await list('workspaces')

  const apply = args.apply === 'true'
  const dropTeams = args['drop-teams'] === 'true'
  let changed = 0

  console.log(
    dropTeams
      ? 'mode: expand team grants onto people AND remove the team grants'
      : 'mode: expand team grants onto people, keep the team grants (additive)',
  )

  for (const workspace of workspaces) {
    const root = `workspaces/${workspace.id}`
    const [teams, collections] = await Promise.all([
      list(`${root}/teams`),
      list(`${root}/collections`),
    ])

    const plan = planWorkspace({ teams, collections, dropTeams })
    if (plan.length === 0) continue

    console.log(`\nworkspace ${workspace.id} — ${plan.length} collection(s) with team grants`)
    for (const entry of plan) {
      console.log(`  # ${entry.name || entry.id}`)
      console.log(`    team grants: ${entry.teamKeys.join(', ')}`)
      if (entry.orphanTeams.length > 0) {
        console.log(`    MISSING teams (grant dropped): ${entry.orphanTeams.join(', ')}`)
      }
      console.log(`    new user grants: ${entry.added.join(', ') || '-'}`)

      if (apply) {
        await patch(`${root}/collections/${entry.id}`, {
          access: entry.access,
          accessIndex: entry.accessIndex,
        }, ['access', 'accessIndex'])
        changed += 1
      }
    }
  }

  console.log(
    apply
      ? `\napplied to ${changed} collection(s)`
      : '\ndry run — nothing written; pass --apply to write',
  )
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
