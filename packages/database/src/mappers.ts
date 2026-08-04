import type {
  CurrencyCode,
  Notification,
  NotificationChannel,
  NotificationLevel,
  Subscription,
  SubscriptionStatus,
  Tenant,
  TenantMember,
  TenantPlan,
  TenantStatus,
  UserProfile,
  UserStatus,
  UUID,
} from '@aikitr/types'
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_LEVELS,
  SUBSCRIPTION_STATUSES,
  SYSTEM_ROLES,
  TENANT_PLANS,
  TENANT_STATUSES,
  USER_STATUSES,
} from '@aikitr/types'

import type {
  NotificationRow,
  ProfileRow,
  SubscriptionRow,
  TenantMemberRow,
  TenantRow,
} from './rows'

/**
 * Narrow a free-form database string onto a union, with an explicit fallback.
 *
 * The database can always contain a value the frontend has never heard of
 * (a migration landed first). Falling back is safer than crashing the page,
 * and infinitely safer than `as UserStatus`.
 */
function toUnion<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

export function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id as UUID,
    email: row.email,
    emailVerified: row.email_verified,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    phone: row.phone,
    status: toUnion<UserStatus>(row.status, USER_STATUSES, 'active'),
    currentTenantId: row.current_tenant_id as UUID | null,
    lastSignInAt: row.last_sign_in_at,
    locale: row.locale,
    metadata: row.metadata ?? {},
    bio: row.bio,
    jobTitle: row.job_title,
    company: row.company,
    timezone: row.timezone,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapTenantRow(row: TenantRow): Tenant {
  const settings = row.settings ?? {}
  return {
    id: row.id as UUID,
    name: row.name,
    slug: row.slug,
    logoUrl: row.logo_url,
    plan: toUnion<TenantPlan>(row.plan, TENANT_PLANS, 'free'),
    status: toUnion<TenantStatus>(row.status, TENANT_STATUSES, 'active'),
    ownerId: row.owner_id as UUID,
    seatsUsed: row.seats_used,
    seatsLimit: row.seats_limit,
    trialEndsAt: row.trial_ends_at,
    settings: {
      defaultLocale: typeof settings['defaultLocale'] === 'string' ? settings['defaultLocale'] : 'zh-CN',
      allowPublicSignup: settings['allowPublicSignup'] === true,
      enforcedAuthProviders: Array.isArray(settings['enforcedAuthProviders'])
        ? (settings['enforcedAuthProviders'] as string[])
        : [],
      featureFlags:
        typeof settings['featureFlags'] === 'object' && settings['featureFlags'] !== null
          ? (settings['featureFlags'] as Record<string, boolean>)
          : {},
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapTenantMemberRow(row: TenantMemberRow): TenantMember {
  return {
    id: row.id as UUID,
    tenantId: row.tenant_id as UUID,
    userId: row.user_id as UUID,
    role: toUnion(row.role, SYSTEM_ROLES, 'member'),
    invitedBy: row.invited_by as UUID | null,
    joinedAt: row.joined_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapNotificationRow(row: NotificationRow): Notification {
  return {
    id: row.id as UUID,
    recipientId: row.recipient_id as UUID,
    tenantId: row.tenant_id as UUID | null,
    channel: toUnion<NotificationChannel>(row.channel, NOTIFICATION_CHANNELS, 'in_app'),
    level: toUnion<NotificationLevel>(row.level, NOTIFICATION_LEVELS, 'info'),
    title: row.title,
    body: row.body,
    actionUrl: row.action_url,
    readAt: row.read_at,
    payload: row.payload ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function mapSubscriptionRow(row: SubscriptionRow): Subscription {
  return {
    id: row.id as UUID,
    tenantId: row.tenant_id as UUID,
    planId: row.plan_id,
    status: toUnion<SubscriptionStatus>(row.status, SUBSCRIPTION_STATUSES, 'active'),
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end,
    trialEndsAt: row.trial_ends_at,
    quantity: row.quantity,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

/** Domain → row, for writes. Only fields the client is allowed to set. */
export function toProfileUpdate(input: Partial<UserProfile>): Partial<ProfileRow> {
  const row: Partial<ProfileRow> = {}
  if (input.displayName !== undefined) row.display_name = input.displayName
  if (input.avatarUrl !== undefined) row.avatar_url = input.avatarUrl
  if (input.phone !== undefined) row.phone = input.phone
  if (input.bio !== undefined) row.bio = input.bio
  if (input.jobTitle !== undefined) row.job_title = input.jobTitle
  if (input.company !== undefined) row.company = input.company
  if (input.timezone !== undefined) row.timezone = input.timezone
  if (input.locale !== undefined) row.locale = input.locale
  return row
}

export function toMoney(amountInMinorUnits: number, currency: string): {
  amountInMinorUnits: number
  currency: CurrencyCode
} {
  const allowed: CurrencyCode[] = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP']
  return {
    amountInMinorUnits,
    currency: allowed.includes(currency as CurrencyCode) ? (currency as CurrencyCode) : 'CNY',
  }
}
