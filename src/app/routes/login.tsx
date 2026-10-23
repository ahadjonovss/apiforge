import { createFileRoute } from '@tanstack/react-router'
import { LoginPage } from '@/features/auth'
import { safeNextPath } from '@/features/auth/application/next-path'

export interface LoginSearch {
  next?: string
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const next = safeNextPath(search.next)
    return next ? { next } : {}
  },
  component: function LoginRoute() {
    const { next } = Route.useSearch()
    return <LoginPage next={next ?? null} />
  },
})
