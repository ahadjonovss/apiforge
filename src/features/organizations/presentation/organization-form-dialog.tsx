import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/shared/ui/button'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import { Modal } from '@/shared/ui/modal'
import { TextField } from '@/shared/ui/text-field'
import { useAuthStore } from '@/features/auth'
import { organizationSchema, type OrganizationValues } from '../application/schemas'
import type { Organization } from '../domain/organization'
import { useOrganizationsStore } from './organizations-store'
import { useT } from '@/app/providers/i18n-provider'

function OrganizationForm({
  organization,
  onClose,
  onSaved,
}: {
  organization?: Organization
  onClose: () => void
  onSaved?: (organization: Organization | null) => void
}) {
  const t = useT()
  const user = useAuthStore((state) => state.user)
  const pending = useOrganizationsStore((state) => state.pending)
  const error = useOrganizationsStore((state) => state.error)
  const createOrganization = useOrganizationsStore((state) => state.createOrganization)
  const updateOrganization = useOrganizationsStore((state) => state.updateOrganization)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: { name: organization?.name ?? '', description: organization?.description ?? '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    if (organization) {
      if (await updateOrganization(organization.id, values)) {
        onSaved?.(null)
        onClose()
      }
      return
    }
    if (!user) return
    const created = await createOrganization(values, {
      id: user.id,
      email: user.email ?? '',
      displayName: user.displayName,
      photoUrl: user.photoUrl,
    })
    if (created) {
      onSaved?.(created)
      onClose()
    }
  })

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <TextField
        label={t('common.name')}
        placeholder="Alif Tech"
        error={t(errors.name?.message as never)}
        {...register('name')}
      />
      <TextField
        label={t('common.description')}
        error={t(errors.description?.message as never)}
        {...register('description')}
      />

      <DataErrorNote error={error} />

      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" loading={pending}>
          {organization ? t('common.save') : t('common.create')}
        </Button>
      </div>
    </form>
  )
}

export function OrganizationFormDialog({
  open,
  organization,
  onClose,
  onSaved,
}: {
  open: boolean
  organization?: Organization
  onClose: () => void
  onSaved?: (organization: Organization | null) => void
}) {
  const t = useT()
  return (
    <Modal
      open={open}
      title={organization ? t('organizations.editTitle') : t('organizations.newTitle')}
      description={organization ? undefined : t('organizations.newHint')}
      onClose={onClose}
    >
      <OrganizationForm organization={organization} onClose={onClose} onSaved={onSaved} />
    </Modal>
  )
}
