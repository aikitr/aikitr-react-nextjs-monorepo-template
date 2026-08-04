import { z } from 'zod'

/**
 * Validation schemas shared by forms, server actions and provider inputs.
 *
 * One definition, three consumers: React Hook Form (via zodResolver), the
 * service layer (defensive validation before hitting a backend), and tests.
 * Types are *inferred* from the schema so they can never drift.
 */

export const emailSchema = z
  .string()
  .min(1, 'Email is required')
  .email('Enter a valid email address')

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[a-z]/, 'Include at least one lowercase letter')
  .regex(/[A-Z]/, 'Include at least one uppercase letter')
  .regex(/\d/, 'Include at least one number')

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(false),
})
export type LoginFormValues = z.infer<typeof loginSchema>

export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    displayName: z.string().min(2, 'Name is too short').max(64).optional(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms to continue' }),
    }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
export type RegisterFormValues = z.infer<typeof registerSchema>

export const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(64).optional(),
  avatarUrl: z.string().url('Enter a valid URL').optional().or(z.literal('')),
  phone: z
    .string()
    .regex(/^\+?[\d\s-]{6,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('')),
  bio: z.string().max(280, 'Keep it under 280 characters').optional(),
  jobTitle: z.string().max(64).optional(),
  company: z.string().max(64).optional(),
  timezone: z.string().max(64).optional(),
  locale: z.string().max(10).optional(),
})
export type UpdateProfileFormValues = z.infer<typeof updateProfileSchema>

export const createTenantSchema = z.object({
  name: z.string().min(2, 'Name is too short').max(64),
  slug: z
    .string()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers and dashes only')
    .optional(),
  plan: z.enum(['free', 'pro', 'business', 'enterprise']).optional(),
})
export type CreateTenantFormValues = z.infer<typeof createTenantSchema>

export const inviteMemberSchema = z.object({
  email: emailSchema,
  role: z.enum(['owner', 'admin', 'member', 'viewer']),
})
export type InviteMemberFormValues = z.infer<typeof inviteMemberSchema>

/** Guards a query string before it is handed to a provider. */
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(128).optional(),
})
export type ListQueryValues = z.infer<typeof listQuerySchema>
