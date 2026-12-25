const RANK = { viewer: 1, editor: 2, admin: 3 }
const LABEL = ['none', 'viewer', 'editor', 'admin']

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

export function effectiveRole({ uid, wsRole, access, teamsOf }) {
  if (wsRole === 'owner' || wsRole === 'admin') return 3
  let best = 0
  const direct = access[`user:${uid}`]
  if (direct) best = Math.max(best, RANK[direct.role] ?? 0)
  for (const teamId of teamsOf) {
    const grant = access[`team:${teamId}`]
    if (grant) best = Math.max(best, RANK[grant.role] ?? 0)
  }
  return best
}

export function teamMembership(team) {
  if (team.members && typeof team.members === 'object') return Object.keys(team.members)
  return Array.isArray(team.memberIds) ? team.memberIds : []
}

export function analyze({ members, teams, collections }) {
  const teamsByUser = new Map()
  for (const team of teams) {
    for (const uid of teamMembership(team.data)) {
      teamsByUser.set(uid, [...(teamsByUser.get(uid) ?? []), team.id])
    }
  }

  return collections.map((entry) => {
    const access = entry.data.access ?? {}
    const rows = members.map((member) => ({
      uid: member.id,
      email: member.data.email ?? '',
      wsRole: member.data.role,
      role: effectiveRole({
        uid: member.id,
        wsRole: member.data.role,
        access,
        teamsOf: teamsByUser.get(member.id) ?? [],
      }),
    }))
    return {
      id: entry.id,
      name: entry.data.name ?? '',
      mode: entry.data.permissions ?? 'legacy',
      grants: Object.keys(access).length,
      loseWrite: rows.filter((row) => row.role < 2),
      loseSettings: rows.filter((row) => row.role === 2),
      keep: rows.filter((row) => row.role >= 2),
    }
  })
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const project = args.project
  const workspaceId = args.workspace
  if (!project || !workspaceId) {
    console.error('usage: node scripts/permissions-dry-run.mjs --project <id> --workspace <id> [--collection <id>]')
    console.error('auth: FIRESTORE_EMULATOR_HOST (emulator) or FIRESTORE_ACCESS_TOKEN (gcloud auth print-access-token)')
    process.exit(2)
  }

  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  const token = emulator ? 'owner' : process.env.FIRESTORE_ACCESS_TOKEN
  if (!token) {
    console.error('FIRESTORE_ACCESS_TOKEN is not set')
    process.exit(2)
  }
  const base = `${emulator ? `http://${emulator}` : 'https://firestore.googleapis.com'}/v1/projects/${project}/databases/(default)/documents`

  async function list(path) {
    const docs = []
    let pageToken = ''
    do {
      const url = `${base}/${path}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`
      const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
      if (!response.ok) throw new Error(`GET ${path}: ${response.status} ${(await response.text()).slice(0, 200)}`)
      const body = await response.json()
      for (const raw of body.documents ?? []) {
        docs.push({ id: raw.name.split('/').pop(), data: fromFields(raw.fields ?? {}) })
      }
      pageToken = body.nextPageToken ?? ''
    } while (pageToken)
    return docs
  }

  const root = `workspaces/${workspaceId}`
  const [members, teams, allCollections] = await Promise.all([
    list(`${root}/members`),
    list(`${root}/teams`),
    list(`${root}/collections`),
  ])
  const collections = args.collection
    ? allCollections.filter((entry) => entry.id === args.collection)
    : allCollections

  console.log(`workspace ${workspaceId}: ${members.length} members, ${teams.length} teams, ${collections.length} collections\n`)

  for (const report of analyze({ members, teams, collections })) {
    console.log(`# ${report.name || report.id} (${report.id}) mode=${report.mode} grants=${report.grants}`)
    if (report.grants === 0) console.log('  no access entries: in strict mode only owner/admin of the workspace can write')
    console.log(`  keep write (${report.keep.length}): ${report.keep.map((r) => `${r.email || r.uid}[${LABEL[r.role]}]`).join(', ') || '-'}`)
    console.log(`  LOSE write (${report.loseWrite.length}): ${report.loseWrite.map((r) => `${r.email || r.uid}[${LABEL[r.role]}]`).join(', ') || '-'}`)
    console.log(`  lose settings/access/delete (editors): ${report.loseSettings.map((r) => r.email || r.uid).join(', ') || '-'}`)
    console.log('')
  }

  const plain = members.filter((m) => m.data.role !== 'owner' && m.data.role !== 'admin')
  console.log(`workspace strict mode would also restrict environments to owner/admin; affected members: ${plain.map((m) => m.data.email || m.id).join(', ') || '-'}`)
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  main().catch((error) => {
    console.error(error.message)
    process.exit(1)
  })
}
