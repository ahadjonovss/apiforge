import { useMemo } from 'react'
import { formatDateTime } from '@/core/lib/format'
import { Modal } from '@/shared/ui/modal'
import { useT } from '@/app/providers/i18n-provider'
import { grantsForSubject, type AccessSubject } from '@/features/collections/domain/access'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import type { WorkspaceMember } from '../domain/workspace'

export function SubjectAccessDialog({
  subject,
  members,
  onClose,
}: {
  subject: AccessSubject | null
  members: WorkspaceMember[]
  onClose: () => void
}) {
  const t = useT()
  const collections = useCollectionsStore((state) => state.collections)

  const name = useMemo(() => {
    if (!subject) return ''
    const member = members.find((item) => item.userId === subject.id)
    return member ? member.displayName || member.email : t('access.unknownUser')
  }, [subject, members, t])

  const grants = useMemo(
    () => (subject ? grantsForSubject(collections, subject) : []),
    [subject, collections],
  )

  const actorName = (userId: string): string => {
    if (!userId) return t('access.unknownUser')
    const member = members.find((item) => item.userId === userId)
    return member ? member.displayName || member.email : t('access.unknownUser')
  }

  if (!subject) return null

  return (
    <Modal
      open
      title={t('access.subjectTitle', { name })}
      description={t('access.subjectUserHint')}
      onClose={onClose}
    >
      {grants.length === 0 ? (
        <p className="py-4 text-xs text-muted-foreground">{t('access.noGrants')}</p>
      ) : (
        <ul className="flex max-h-[60vh] flex-col divide-y divide-border overflow-auto">
          {grants.map((item) => (
            <li key={item.collection.id} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{item.collection.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {t('access.addedLine', {
                    who: actorName(item.grant.addedBy),
                    when: formatDateTime(item.grant.addedAt),
                  })}
                </p>
              </div>

              <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                {t(`access.role.${item.grant.role}` as never)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
