import { ShieldCheck } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import type { WorkspaceRole } from '../domain/workspace'
import { useT } from '@/app/providers/i18n-provider'

export function RoleBadge({ role }: { role: WorkspaceRole }) {
  const t = useT()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
        role === 'owner' ? 'bg-entity-orange/12 text-entity-orange' : 'bg-muted text-foreground',
      )}
    >
      {role === 'owner' && <ShieldCheck className="size-2.5" />}
      {t(`role.${role}`)}
    </span>
  )
}
