import type { OAuthProviderId, UUID } from '@aikitr/types'

import type { AppUser } from './app-user'
import type { AuthService } from './auth/auth.service'
import type { NotificationService } from './notification/notification.service'
import type { PaymentService } from './payment/payment.service'
import type { StorageService } from './storage/storage.service'
import type { TenantService } from './tenant/tenant.service'
import type { UserService } from './user/user.service'

export const SERVICE_PROVIDER_NAMES = ['supabase', 'selfhosted', 'firebase', 'mock'] as const
export type ServiceProviderName = (typeof SERVICE_PROVIDER_NAMES)[number]

/**
 * What a provider can actually do.
 *
 * Not every backend supports realtime or hosted billing. Rather than crashing
 * at runtime, the UI feature-detects: `if (services.capabilities.realtime)`.
 * This is what keeps "swap the backend" from becoming "rewrite the UI".
 */
export interface ProviderCapabilities {
  realtime: boolean
  fileUpload: boolean
  signedUrls: boolean
  multiTenancy: boolean
  hostedBillingPortal: boolean
  oauthProviders: readonly OAuthProviderId[]
  /** Server-side row-level security is enforced by the backend itself. */
  rowLevelSecurity: boolean
}

export interface ServiceLogger {
  debug: (message: string, context?: Record<string, unknown>) => void
  warn: (message: string, context?: Record<string, unknown>) => void
  error: (message: string, context?: Record<string, unknown>) => void
}

/** Config shared by every provider. Provider-specific fields extend this. */
export interface BaseProviderConfig {
  environment?: 'development' | 'test' | 'production'
  defaultTenantId?: UUID
  defaultLocale?: string
  logger?: ServiceLogger
}

/**
 * The object business code holds.
 *
 * `services.user.getProfile()` — no knowledge of what is behind it.
 *
 * `TUser` is the **backend-native** user shape. Provider packages pin it to
 * their own type (`ServiceProvider<UserDTO>`); shared layers leave it to the
 * default, which resolves to whatever the consuming app registered via
 * `AppUserRegistry`. See `app-user.ts`.
 */
export interface ServiceProvider<TUser = AppUser> {
  readonly name: ServiceProviderName
  readonly capabilities: ProviderCapabilities

  readonly auth: AuthService<TUser>
  readonly user: UserService<TUser>
  readonly tenant: TenantService
  readonly storage: StorageService
  readonly notification: NotificationService
  readonly payment: PaymentService

  /** Release sockets, realtime channels and timers. Called on teardown. */
  dispose?: () => Promise<void>
}

/** Public alias — reads better at call sites than `ServiceProvider`. */
export type Services<TUser = AppUser> = ServiceProvider<TUser>

/** Every provider package exports a function of this shape. */
export type ServiceProviderFactory<
  TUser = AppUser,
  TConfig extends BaseProviderConfig = BaseProviderConfig,
> = (config: TConfig) => ServiceProvider<TUser>

export const DEFAULT_CAPABILITIES: ProviderCapabilities = {
  realtime: false,
  fileUpload: false,
  signedUrls: false,
  multiTenancy: false,
  hostedBillingPortal: false,
  oauthProviders: [],
  rowLevelSecurity: false,
}
