import { useState } from 'react'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useAuthStore } from '@/features/auth'
import type { AccessSubject } from '@/features/collections/domain/access'
import type { ApiCollection } from '@/features/collections/domain/collection'
import { useCollectionsStore } from '@/features/collections/presentation/collections-store'
import { canManage, canManageCollections, type WorkspaceMember } from '../domain/workspace'
import { SubjectAccessDialog } from './subject-access-dialog'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

export function useWorkspaceActions(workspaceId: string) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const current = useWorkspacesStore((state) => state.current)
  const members = useWorkspacesStore((state) => state.members)
  const removeMember = useWorkspacesStore((state) => state.removeMember)
  const removeCollection = useCollectionsStore((state) => state.removeCollection)

  const { ask, dialog } = useConfirm()
  const [subject, setSubject] = useState<AccessSubject | null>(null)

  const owner = current ? canManage(current, user?.id ?? null) : false
  const manages = canManageCollections(members, user?.id ?? null)

  return {
    owner,
    manages,
    showAccess: setSubject,
    deleteCollection: (item: ApiCollection) =>
      ask({
        title: t('confirm.deleteCollection', { name: item.name }),
        description: t('confirm.deleteCollectionHint'),
        onConfirm: () => removeCollection(workspaceId, item.id),
      }),
    removeMember: (member: WorkspaceMember) =>
      ask({
        title: t('confirm.removeMember', { name: member.displayName || member.email }),
        description: t('confirm.removeMemberHint'),
        confirmLabel: t('workspace.removeMember'),
        onConfirm: () => removeMember(workspaceId, member.userId),
      }),
    overlays: (
      <>
        <SubjectAccessDialog
          subject={subject}
          members={members}
          onClose={() => setSubject(null)}
        />
        {dialog}
      </>
    ),
  }
}
