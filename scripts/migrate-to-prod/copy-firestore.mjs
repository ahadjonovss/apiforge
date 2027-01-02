import { execFileSync } from 'node:child_process'

const SOURCE = 'apiforge-dev'
const TARGET = 'apiforge-prod'

const argv = process.argv.slice(2)
const write = argv.includes('--write')
const force = argv.includes('--force')
const account = argv.find((a) => a.startsWith('--account='))?.slice('--account='.length)

let token = ''
let tokenAt = 0

function accessToken() {
  if (!token || Date.now() - tokenAt > 20 * 60_000) {
    token = execFileSync(
      'gcloud',
      ['auth', 'print-access-token', ...(account ? [`--account=${account}`] : [])],
      { encoding: 'utf8' },
    ).trim()
    tokenAt = Date.now()
  }
  return token
}

const root = (project) => `projects/${project}/databases/(default)/documents`

async function api(project, method, path, body) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(`https://firestore.googleapis.com/v1/${path}`, {
      method,
      headers: {
        authorization: `Bearer ${accessToken()}`,
        'x-goog-user-project': project,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (response.ok) return response.json()
    const text = await response.text()
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
      continue
    }
    throw new Error(`${method} ${path} → ${response.status}: ${text}`)
  }
}

async function collectionIds(project, docPath) {
  const ids = []
  let pageToken
  do {
    const res = await api(project, 'POST', `${docPath}:listCollectionIds`, { pageSize: 300, pageToken })
    ids.push(...(res.collectionIds ?? []))
    pageToken = res.nextPageToken
  } while (pageToken)
  return ids
}

async function* documents(project, parentPath, collectionId) {
  let pageToken
  do {
    const query = new URLSearchParams({ pageSize: '300', showMissing: 'true' })
    if (pageToken) query.set('pageToken', pageToken)
    const res = await api(project, 'GET', `${parentPath}/${collectionId}?${query}`)
    yield* res.documents ?? []
    pageToken = res.nextPageToken
  } while (pageToken)
}

const sourceRoot = root(SOURCE)
const targetRoot = root(TARGET)
const retarget = (name) => targetRoot + name.slice(sourceRoot.length)

function remap(value) {
  if (Array.isArray(value)) return value.map(remap)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        k === 'referenceValue' && typeof v === 'string' && v.startsWith(sourceRoot) ? retarget(v) : remap(v),
      ]),
    )
  }
  return value
}

let writes = []
let total = 0
const counts = new Map()

async function flush() {
  if (writes.length === 0) return
  if (write) {
    const res = await api(TARGET, 'POST', `${targetRoot}:batchWrite`, { writes })
    const failed = (res.status ?? []).filter((s) => s.code)
    if (failed.length) throw new Error(`batchWrite: ${failed.length} ta yozuv rad etildi: ${JSON.stringify(failed[0])}`)
  }
  writes = []
}

async function copy(parentPath) {
  for (const id of await collectionIds(SOURCE, parentPath)) {
    for await (const doc of documents(SOURCE, parentPath, id)) {
      if (doc.createTime) {
        const rel = doc.name.slice(sourceRoot.length + 1)
        const group = rel.split('/').filter((_, i) => i % 2 === 0).join('/')
        counts.set(group, (counts.get(group) ?? 0) + 1)
        writes.push({ update: { name: retarget(doc.name), fields: remap(doc.fields ?? {}) } })
        total += 1
        if (writes.length >= 400) await flush()
      }
      await copy(doc.name)
    }
  }
}

const existing = await collectionIds(TARGET, targetRoot)
if (existing.length > 0 && !force) {
  console.error(`Prod bo'sh emas (${existing.join(', ')}). Ustiga yozish uchun --force qo'shing.`)
  process.exit(1)
}

await copy(sourceRoot)
await flush()

for (const [path, n] of [...counts].sort()) console.log(`${path.padEnd(48)} ${n}`)
console.log(`\nJami: ${total} hujjat — ${write ? "prod'ga yozildi" : 'DRY RUN, hech narsa yozilmadi (--write bilan yozadi)'}`)
