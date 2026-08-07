import type { BaseEntity, ISODateString, ListQuery, Nullable, UUID } from './common'

export const USER_STATUSES = ['active', 'invited', 'suspended', 'deleted'] as const
export type UserStatus = (typeof USER_STATUSES)[number]

/**
 * The canonical user of the platform.
 *
 * The Spring adapter maps its wire `UserDTO` into this shape at the boundary
 * (`mapUserDTO` in `@aikitr/api-client/spring`), so no layer above the adapter
 * ever sees the backend's field names.
 */
export interface User extends BaseEntity {
  email: string
  emailVerified: boolean
  displayName: Nullable<string>
  avatarUrl: Nullable<string>
  phone: Nullable<string>
  status: UserStatus
  /** Tenant the user is currently acting in. Null for platform-level accounts. */
  currentTenantId: Nullable<UUID>
  lastSignInAt: Nullable<ISODateString>
  locale: Nullable<string>
  /** Provider-specific extras, deliberately typed as unknown to keep callers honest. */
  metadata: Record<string, unknown>
}

/** Extended profile information, stored separately from the auth record. */
export interface UserProfile extends User {
  bio: Nullable<string>
  jobTitle: Nullable<string>
  company: Nullable<string>
  timezone: Nullable<string>
}

export interface UpdateProfileInput {
  displayName?: string
  avatarUrl?: string
  phone?: string
  bio?: string
  jobTitle?: string
  company?: string
  timezone?: string
  locale?: string
}

export interface CreateUserInput {
  email: string
  displayName?: string
  password?: string
  tenantId?: UUID
  roleIds?: UUID[]
  sendInvitation?: boolean
}

export type UserSortField = 'createdAt' | 'updatedAt' | 'email' | 'displayName' | 'lastSignInAt'

export interface UserFilters {
  status?: UserStatus[]
  tenantId?: UUID
  roleId?: UUID
  emailVerified?: boolean
  createdAfter?: ISODateString
  createdBefore?: ISODateString
}

export type UserListQuery = ListQuery<UserSortField, UserFilters>
