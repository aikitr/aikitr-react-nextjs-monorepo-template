import type {
  AuthTokens,
  CurrencyCode,
  Notification,
  NotificationChannel,
  NotificationLevel,
  Paginated,
  StorageBucket,
  StoredFile,
  Subscription,
  SubscriptionStatus,
  SystemRoleName,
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
import { buildPageInfo } from '@aikitr/utils'

/**
 * The wire format of the Spring Cloud backend.
 *
 * These interfaces describe what the server *actually sends* — camelCase Java
 * beans, epoch seconds, seat counts as `Integer`. They exist so that the
 * translation into the domain model is one explicit, reviewable step.
 *
 * Rule: no DTO ever leaves this package.
 */

export interface SpringPage<T> {
  content: T[]
  totalElements: number
  totalPages: number
  /** Spring pages are zero-based; the domain is one-based. */
  number: number
  size: number
  first: boolean
  last: boolean
}

export interface UserDTO {
  id: string
  email: string
  emailVerified: boolean
  displayName: string | null
  avatarUrl: string | null
  phone: string | null
  status: string
  currentTenantId: string | null
  lastSignInAt: string | null
  locale: string | null
  bio?: string | null
  jobTitle?: string | null
  company?: string | null
  timezone?: string | null
  attributes?: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
}

export interface TokenResponseDTO {
  accessToken: string
  refreshToken: string | null
  /** Seconds until expiry, the OAuth2 convention. */
  expiresIn: number
  tokenType?: string
  scope?: string
}

export interface LoginResponseDTO extends TokenResponseDTO {
  user: UserDTO
  tenantId: string | null
}

export interface TenantDTO {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  plan: string
  status: string
  ownerId: string
  seatsUsed: number
  seatsLimit: number | null
  trialEndsAt: string | null
  settings: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
}

export interface TenantMemberDTO {
  id: string
  tenantId: string
  userId: string
  role: string
  invitedBy: string | null
  joinedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface NotificationDTO {
  id: string
  recipientId: string
  tenantId: string | null
  channel: string
  level: string
  title: string
  body: string | null
  actionUrl: string | null
  readAt: string | null
  payload: Record<string, unknown> | null
  createdAt: string
  updatedAt: string
}

export interface StoredFileDTO {
  id: string
  bucket: string
  path: string
  name: string
  mimeType: string
  sizeInBytes: number
  checksum: string | null
  uploadedBy: string | null
  createdAt: string
  metadata: Record<string, string> | null
}

export interface SubscriptionDTO {
  id: string
  tenantId: string
  planId: string
  status: string
  currentPeriodStart: string
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  trialEndsAt: string | null
  quantity: number
  createdAt: string
  updatedAt: string
}

export interface MoneyDTO {
  amount: number
  currency: string
  /** Some services send majors ("19.90"), some send minors (1990). */
  scale?: number
}

function toUnion<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

export function mapUserDTO(dto: UserDTO): UserProfile {
  return {
    id: dto.id as UUID,
    email: dto.email,
    emailVerified: dto.emailVerified,
    displayName: dto.displayName,
    avatarUrl: dto.avatarUrl,
    phone: dto.phone,
    status: toUnion<UserStatus>(dto.status, USER_STATUSES, 'active'),
    currentTenantId: dto.currentTenantId as UUID | null,
    lastSignInAt: dto.lastSignInAt,
    locale: dto.locale,
    metadata: dto.attributes ?? {},
    bio: dto.bio ?? null,
    jobTitle: dto.jobTitle ?? null,
    company: dto.company ?? null,
    timezone: dto.timezone ?? null,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function mapTokens(dto: TokenResponseDTO): AuthTokens {
  return {
    accessToken: dto.accessToken,
    refreshToken: dto.refreshToken,
    // `expiresIn` is relative and therefore useless five minutes later.
    // The domain stores an absolute instant.
    expiresAt: new Date(Date.now() + dto.expiresIn * 1000).toISOString(),
    tokenType: 'Bearer',
  }
}

export function mapTenantDTO(dto: TenantDTO): Tenant {
  const settings = dto.settings ?? {}
  return {
    id: dto.id as UUID,
    name: dto.name,
    slug: dto.slug,
    logoUrl: dto.logoUrl,
    plan: toUnion<TenantPlan>(dto.plan, TENANT_PLANS, 'free'),
    status: toUnion<TenantStatus>(dto.status, TENANT_STATUSES, 'active'),
    ownerId: dto.ownerId as UUID,
    seatsUsed: dto.seatsUsed,
    seatsLimit: dto.seatsLimit,
    trialEndsAt: dto.trialEndsAt,
    settings: {
      defaultLocale:
        typeof settings['defaultLocale'] === 'string' ? settings['defaultLocale'] : 'zh-CN',
      allowPublicSignup: settings['allowPublicSignup'] === true,
      enforcedAuthProviders: Array.isArray(settings['enforcedAuthProviders'])
        ? (settings['enforcedAuthProviders'] as string[])
        : [],
      featureFlags:
        typeof settings['featureFlags'] === 'object' && settings['featureFlags'] !== null
          ? (settings['featureFlags'] as Record<string, boolean>)
          : {},
    },
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function mapTenantMemberDTO(dto: TenantMemberDTO): TenantMember {
  return {
    id: dto.id as UUID,
    tenantId: dto.tenantId as UUID,
    userId: dto.userId as UUID,
    role: toUnion<SystemRoleName>(dto.role, SYSTEM_ROLES, 'member'),
    invitedBy: dto.invitedBy as UUID | null,
    joinedAt: dto.joinedAt,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function mapNotificationDTO(dto: NotificationDTO): Notification {
  return {
    id: dto.id as UUID,
    recipientId: dto.recipientId as UUID,
    tenantId: dto.tenantId as UUID | null,
    channel: toUnion<NotificationChannel>(dto.channel, NOTIFICATION_CHANNELS, 'in_app'),
    level: toUnion<NotificationLevel>(dto.level, NOTIFICATION_LEVELS, 'info'),
    title: dto.title,
    body: dto.body,
    actionUrl: dto.actionUrl,
    readAt: dto.readAt,
    payload: dto.payload ?? {},
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function mapStoredFileDTO(dto: StoredFileDTO, bucket: StorageBucket): StoredFile {
  return {
    id: dto.id as UUID,
    bucket,
    path: dto.path,
    name: dto.name,
    mimeType: dto.mimeType,
    sizeInBytes: dto.sizeInBytes,
    checksum: dto.checksum,
    uploadedBy: dto.uploadedBy as UUID | null,
    createdAt: dto.createdAt,
    metadata: dto.metadata ?? {},
  }
}

export function mapSubscriptionDTO(dto: SubscriptionDTO): Subscription {
  return {
    id: dto.id as UUID,
    tenantId: dto.tenantId as UUID,
    planId: dto.planId,
    status: toUnion<SubscriptionStatus>(dto.status, SUBSCRIPTION_STATUSES, 'active'),
    currentPeriodStart: dto.currentPeriodStart,
    currentPeriodEnd: dto.currentPeriodEnd,
    cancelAtPeriodEnd: dto.cancelAtPeriodEnd,
    trialEndsAt: dto.trialEndsAt,
    quantity: dto.quantity,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function mapMoneyDTO(dto: MoneyDTO): { amountInMinorUnits: number; currency: CurrencyCode } {
  const allowed: CurrencyCode[] = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP']
  // scale 2 means the server sent majors; normalise everything to minors.
  const minor =
    dto.scale === undefined || dto.scale === 0 ? dto.amount : Math.round(dto.amount * 100)
  return {
    amountInMinorUnits: minor,
    currency: allowed.includes(dto.currency as CurrencyCode)
      ? (dto.currency as CurrencyCode)
      : 'CNY',
  }
}

/** Spring `Page<T>` → domain `Paginated<T>`, including the off-by-one. */
export function mapPage<TDto, TDomain>(
  page: SpringPage<TDto>,
  map: (dto: TDto) => TDomain
): Paginated<TDomain> {
  return {
    items: page.content.map(map),
    pageInfo: buildPageInfo({
      page: page.number + 1,
      pageSize: page.size,
      total: page.totalElements,
    }),
  }
}
