import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { Modal } from '@/shared/ui/modal'
import { TextField } from '@/shared/ui/text-field'
import { organizationMemberSchema, type OrganizationMemberValues } from '../application/schemas'
import { useOrganizationsStore } from './organizations-store'
import { useT } from '@/app/providers/i18n-provider'

function MemberForm({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const t = useT()
  const pending = useOrganizationsStore((state) => state.pending)
  const error = useOrganizationsStore((state) => state.error)
  const addMember = useOrganizationsStore((state) => state.addMember)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OrganizationMemberValues>({
    resolver: zodResolver(organizationMemberSchema),
    defaultValues: { email: '', role: 'member' },
  })

  const onSubmit = handleSubmit(async (values) => {
    if (await addMember(organizationId, values.email, values.role)) onClose()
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

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" loading={pending}>
          {t('common.add')}
        </Button>
      </div>
    </form>
  )
}

export function AddOrganizationMemberDialog({
  organizationId,
  open,
  onClose,
}: {
  organizationId: string
  open: boolean
  onClose: () => void
}) {
  const t = useT()
  return (
    <Modal
      open={open}
      title={t('organization.addMember')}
      description={t('organization.addMemberHint')}
      onClose={onClose}
    >
      <MemberForm organizationId={organizationId} onClose={onClose} />
    </Modal>
  )
}
