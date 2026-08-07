import type { OAuthProviderId, UUID } from '@aikitr/types'

import type { AuthService } from './auth/auth.service'
import type { NotificationService } from './notification/notification.service'
import type { PaymentService } from './payment/payment.service'
import type { StorageService } from './storage/storage.service'
import type { TenantService } from './tenant/tenant.service'
import type { UserService } from './user/user.service'

/**
 * The single backend this platform targets.
 *
 * Kept as a value rather than inlined because it is stamped onto every
 * `ServiceError.provider` and shown in diagnostics; one constant means the
 * string in a Sentry event always matches the string in a capability panel.
 */
export const PROVIDER_NAME = 'spring'
export type ProviderName = typeof PROVIDER_NAME

/**
 * What the backend can actually do.
 *
 * Deployments differ — a gateway without an SSE endpoint, an environment with
 * object storage disabled, a tier without the hosted billing portal. The UI
 * feature-detects (`if (capabilities.realtime)`) instead of assuming, so a
 * capability being switched off downgrades one panel rather than crashing a
 * page.
 */
export interface Capabilities {
  realtime: boolean
  fileUpload: boolean
  signedUrls: boolean
  multiTenancy: boolean
  hostedBillingPortal: boolean
  oauthProviders: readonly OAuthProviderId[]
  /** Row-level security is enforced by the datastore rather than the service layer. */
  rowLevelSecurity: boolean
}

export interface ServiceLogger {
  debug: (message: string, context?: Record<string, unknown>) => void
  warn: (message: string, context?: Record<string, unknown>) => void
  error: (message: string, context?: Record<string, unknown>) => void
}

/** Configuration every service needs, regardless of which endpoint it calls. */
export interface BaseProviderConfig {
  environment?: 'development' | 'test' | 'production'
  defaultTenantId?: UUID
  defaultLocale?: string
  logger?: ServiceLogger
}

/**
 * The object business code holds.
 *
 * `services.user.getProfile()` — no HTTP, no token handling, no knowledge of
 * Spring's pagination conventions. Everything behind this interface lives in
 * `@aikitr/api-client/spring`, which only the composition root imports.
 */
export interface ServiceProvider {
  readonly name: ProviderName
  readonly capabilities: Capabilities

  readonly auth: AuthService
  readonly user: UserService
  readonly tenant: TenantService
  readonly storage: StorageService
  readonly notification: NotificationService
  readonly payment: PaymentService

  /** Release sockets, realtime channels and timers. Called on teardown. */
  dispose?: () => Promise<void>
}

/** Public alias — reads better at call sites than `ServiceProvider`. */
export type Services = ServiceProvider

/**
 * All-off baseline.
 *
 * Tests and fixtures spread this and flip the one flag under test, so adding
 * a capability to the interface does not break every fake in the repo.
 */
export const DEFAULT_CAPABILITIES: Capabilities = {
  realtime: false,
  fileUpload: false,
  signedUrls: false,
  multiTenancy: false,
  hostedBillingPortal: false,
  oauthProviders: [],
  rowLevelSecurity: false,
}
