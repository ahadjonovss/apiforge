import type { ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { ZodType } from 'zod'
import type { EntityColor } from '@/core/domain/entity-appearance'
import type { DataErrorDetail } from '@/core/domain/data-error'
import { useT } from '@/app/providers/i18n-provider'
import { Button } from './button'
import { DataErrorNote } from './data-error-note'
import { IconColorPicker } from './icon-color-picker'
import { Modal } from './modal'
import { TextField } from './text-field'

export interface EntityFormValues {
  name: string
  description: string
  icon: string
  color: EntityColor
}

interface Props {
  open: boolean
  title: string
  description?: string
  submitLabel: string
  initial: EntityFormValues
  schema: ZodType<EntityFormValues>
  namePlaceholder?: string
  pending: boolean
  error: DataErrorDetail | null
  extra?: ReactNode
  onSubmit: (values: EntityFormValues) => Promise<boolean>
  onClose: () => void
}

function EntityForm({
  initial,
  schema,
  namePlaceholder,
  submitLabel,
  pending,
  error,
  extra,
  onSubmit,
  onClose,
}: Omit<Props, 'open' | 'title' | 'description'>) {
  const t = useT()
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<EntityFormValues>({
    resolver: zodResolver(schema as never),
    defaultValues: initial,
  })

  const name = watch('name')
  const description = watch('description')
  const icon = watch('icon')
  const color = watch('color')

  const submit = handleSubmit(async (values) => {
    if (await onSubmit(values)) onClose()
  })

  return (
    <form onSubmit={submit} className="flex max-h-[75vh] flex-col gap-3 overflow-auto">
      <IconColorPicker
        value={{ icon, color }}
        onChange={(next) => {
          setValue('icon', next.icon)
          setValue('color', next.color)
        }}
        name={name}
        description={description}
      />
      <TextField
        label={t('common.name')}
        placeholder={namePlaceholder}
        error={t(errors.name?.message as never)}
        {...register('name')}
      />
      <TextField
        label={t('common.description')}
        placeholder={t('common.optional')}
        error={t(errors.description?.message as never)}
        {...register('description')}
      />
      {extra}
      <DataErrorNote error={error} />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

export function EntityFormDialog({ open, title, description, onClose, ...form }: Props) {
  return (
    <Modal open={open} title={title} description={description} onClose={onClose} size="form">
      <EntityForm onClose={onClose} {...form} />
    </Modal>
  )
}
