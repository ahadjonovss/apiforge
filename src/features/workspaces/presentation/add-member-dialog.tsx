import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { Modal } from '@/shared/ui/modal'
import { TextField } from '@/shared/ui/text-field'
import { memberSchema, type MemberValues } from '../application/schemas'
import { workspaceService } from '../composition'
import type { LookedUpUser } from '../domain/user-lookup'
import type { WorkspaceRole } from '../domain/workspace'
import { useWorkspacesStore } from './workspaces-store'
import { useT } from '@/app/providers/i18n-provider'

function RoleSelect({
  value,
  onChange,
}: {
  value?: WorkspaceRole
  onChange?: (role: WorkspaceRole) => void
}) {
  const t = useT()
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium">{t('common.role')}</label>
      <select
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value as WorkspaceRole) : undefined}
        className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
      >
        <option value="member">{t('role.member')}</option>
        <option value="admin">{t('role.admin')}</option>
      </select>
    </div>
  )
}

function Actions({ pending, disabled, onClose }: { pending: boolean; disabled?: boolean; onClose: () => void }) {
  const t = useT()
  return (
    <div className="flex justify-end gap-2">
      <Button variant="ghost" size="sm" onClick={onClose}>
        {t('common.cancel')}
      </Button>
      <Button type="submit" size="sm" loading={pending} disabled={disabled}>
        {t('common.add')}
      </Button>
    </div>
  )
}

function EmailForm({ workspaceId, onClose }: { workspaceId: string; onClose: () => void }) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const addMember = useWorkspacesStore((state) => state.addMember)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<MemberValues>({
    resolver: zodResolver(memberSchema),
    defaultValues: { email: '', role: 'member' },
  })

  const onSubmit = handleSubmit(async (values) => {
    if (await addMember(workspaceId, values.email, values.role)) onClose()
  })

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <TextField
        label={t('common.email')}
        type="email"
        placeholder="hamkasb@example.com"
        error={t(errors.email?.message as never)}
        {...register('email')}
      />

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium">{t('common.role')}</label>
        <select
          className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
          {...register('role')}
        >
          <option value="member">{t('role.member')}</option>
          <option value="admin">{t('role.admin')}</option>
        </select>
      </div>

      <DataErrorNote error={error} />
      <Actions pending={pending} onClose={onClose} />
    </form>
  )
}

function OrganizationForm({ workspaceId, onClose }: { workspaceId: string; onClose: () => void }) {
  const t = useT()
  const pending = useWorkspacesStore((state) => state.pending)
  const error = useWorkspacesStore((state) => state.error)
  const addOrganizationMember = useWorkspacesStore((state) => state.addOrganizationMember)

  const [candidates, setCandidates] = useState<LookedUpUser[] | null>(null)
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState<WorkspaceRole>('member')

  useEffect(() => {
    let active = true
    workspaceService
      .organizationCandidates(workspaceId)
      .then((items) => {
        if (!active) return
        setCandidates(items)
        setUserId(items[0]?.id ?? '')
      })
      .catch(() => active && setCandidates([]))
    return () => {
      active = false
    }
  }, [workspaceId])

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (userId && (await addOrganizationMember(workspaceId, userId, role))) onClose()
  }

  if (candidates === null) {
    return <p className="text-xs text-muted-foreground">{t('common.loading')}</p>
  }

  if (candidates.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">{t('workspace.noOrgCandidates')}</p>
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium">{t('members.member')}</label>
        <select
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
          className="rounded-md border border-border bg-card px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-ring"
        >
          {candidates.map((person) => (
            <option key={person.id} value={person.id}>
              {person.displayName ? `${person.displayName} · ${person.email}` : person.email}
            </option>
          ))}
        </select>
      </div>

      <RoleSelect value={role} onChange={setRole} />

      <DataErrorNote error={error} />
      <Actions pending={pending} disabled={!userId} onClose={onClose} />
    </form>
  )
}

export function AddMemberDialog({
  workspaceId,
  open,
  onClose,
}: {
  workspaceId: string
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  const organizationId = useWorkspacesStore((state) => state.current?.organizationId ?? null)

  return (
    <Modal
      open={open}
      title={t('workspace.addMember')}
      description={organizationId ? t('workspace.addOrgMemberHint') : t('workspace.addMemberHint')}
      onClose={onClose}
    >
      {organizationId ? (
        <OrganizationForm workspaceId={workspaceId} onClose={onClose} />
      ) : (
        <EmailForm workspaceId={workspaceId} onClose={onClose} />
      )}
    </Modal>
  )
}
