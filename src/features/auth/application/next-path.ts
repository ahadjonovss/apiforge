export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string') return null

  const path = value.trim()
  if (path.length < 1 || path.length > 2048) return null
  if (path[0] !== '/') return null
  if (path[1] === '/' || path[1] === '\\') return null
  if (path.startsWith('/login') || path.startsWith('/register')) return null

  return path
}
