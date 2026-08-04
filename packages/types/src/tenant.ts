import type { BaseEntity, ISODateString, ListQuery, Nullable, UUID } from './common'
import type { SystemRoleName } from './permission'

export const TENANT_PLANS = ['free', 'pro', 'business', 'enterprise'] as const
export type TenantPlan = (typeof TENANT_PLANS)[number]

export const TENANT_STATUSES = ['active', 'trialing', 'past_due', 'suspended'] as const
export type TenantStatus = (typeof TENANT_STATUSES)[number]

export interface Tenant extends BaseEntity {
  name: string
  /** URL-safe identifier used for subdomain or path-based routing. */
  slug: string
  logoUrl: Nullable<string>
  plan: TenantPlan
  status: TenantStatus
  ownerId: UUID
  seatsUsed: number
  seatsLimit: Nullable<number>
  trialEndsAt: Nullable<ISODateString>
  settings: TenantSettings
}

export interface TenantSettings {
  defaultLocale: string
  allowPublicSignup: boolean
  enforcedAuthProviders: string[]
  featureFlags: Record<string, boolean>
}

export interface TenantMember extends BaseEntity {
  tenantId: UUID
  userId: UUID
  role: SystemRoleName
  invitedBy: Nullable<UUID>
  joinedAt: Nullable<ISODateString>
}

export interface CreateTenantInput {
  name: string
  slug?: string
  plan?: TenantPlan
}

export interface InviteMemberInput {
  tenantId: UUID
  email: string
  role: SystemRoleName
}

export type TenantSortField = 'createdAt' | 'name' | 'plan' | 'seatsUsed'

export interface TenantFilters {
  plan?: TenantPlan[]
  status?: TenantStatus[]
  ownerId?: UUID
}

export type TenantListQuery = ListQuery<TenantSortField, TenantFilters>
