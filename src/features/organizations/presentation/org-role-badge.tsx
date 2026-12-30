import { Crown } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { useT } from '@/app/providers/i18n-provider'
import type { OrgRole } from '../domain/organization'

export function OrgRoleBadge({ role }: { role: OrgRole }) {
  const t = useT()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
        role === 'lead' ? 'bg-entity-violet/12 text-entity-violet' : 'bg-muted text-foreground',
      )}
    >
      {role === 'lead' && <Crown className="size-2.5" />}
      {t(`orgRole.${role}`)}
    </span>
  )
}
