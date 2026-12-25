import { cn } from '@/core/lib/cn'
import type { HttpMethod } from '@/core/domain/http'
import { METHOD_CLASS } from './method-class'

export function MethodBadge({ method, className }: { method: HttpMethod; className?: string }) {
  return (
    <span className={cn('font-mono text-[11px] font-bold', METHOD_CLASS[method], className)}>
      {method}
    </span>
  )
}
