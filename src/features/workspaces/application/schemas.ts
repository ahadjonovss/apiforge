import { z } from 'zod'
import { ENTITY_COLORS } from '@/core/domain/entity-appearance'

const appearance = {
  icon: z.string().trim().min(1).max(40),
  color: z.enum(ENTITY_COLORS),
}

export const workspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'validation.titleMin')
    .max(60, 'validation.titleMax'),
  description: z.string().trim().max(200, 'validation.descMax'),
  ...appearance,
})

export const teamSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'validation.titleMin')
    .max(60, 'validation.titleMax'),
  description: z.string().trim().max(200, 'validation.descMax'),
  ...appearance,
})

export const memberSchema = z.object({
  email: z.email('validation.emailInvalid'),
  role: z.enum(['admin', 'member']),
})

export type WorkspaceValues = z.infer<typeof workspaceSchema>
export type TeamValues = z.infer<typeof teamSchema>
export type MemberValues = z.infer<typeof memberSchema>
