import { z } from 'zod'

export const organizationSchema = z.object({
  name: z.string().trim().min(2, 'validation.titleMin').max(60, 'validation.titleMax'),
  description: z.string().trim().max(200, 'validation.descMax'),
})

export const organizationMemberSchema = z.object({
  email: z.email('validation.emailInvalid'),
  role: z.enum(['admin', 'member']),
})

export type OrganizationValues = z.infer<typeof organizationSchema>
export type OrganizationMemberValues = z.infer<typeof organizationMemberSchema>
