/**
 * @aikitr/services-core — the contract layer.
 *
 * This package contains *no implementation*: only interfaces, the shared error
 * vocabulary, and the provider contract. It is the seam that lets the platform
 * move from Supabase to Spring Cloud to a private deployment without the
 * application layer noticing.
 *
 * Dependency rule: services-core depends on @aikitr/types and nothing else.
 */

export * from './errors'
export * from './context'
export * from './provider'
export type { AppUser, AppUserRegistry, IdentifiableUser } from './app-user'

export type { AuthService, OAuthRedirect, RegisterResult } from './auth/auth.service'
export type { UserService } from './user/user.service'
export type { TenantService } from './tenant/tenant.service'
export type { StorageService } from './storage/storage.service'
export type { NotificationService, NotificationListener } from './notification/notification.service'
export type { PaymentService } from './payment/payment.service'
