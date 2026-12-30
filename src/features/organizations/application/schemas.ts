import { z } from 'zod'
import { ENTITY_COLORS } from '@/core/domain/entity-appearance'

export const organizationSchema = z.object({
  name: z.string().trim().min(2, 'validation.titleMin').max(60, 'validation.titleMax'),
  description: z.string().trim().max(200, 'validation.descMax'),
  icon: z.string().trim().min(1).max(40),
  color: z.enum(ENTITY_COLORS),
})

export type OrganizationValues = z.infer<typeof organizationSchema>
