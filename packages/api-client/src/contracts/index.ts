/**
 * The contract layer — interfaces, the error vocabulary, the provider shape.
 *
 * No implementation lives here, and nothing in this folder knows that the
 * backend is Spring Cloud. That is the seam: business code imports the
 * contract surface (`@aikitr/api-client`) and never the adapter behind it
 * (`@aikitr/api-client/spring`), so the transport can be re-pointed,
 * instrumented or faked without the application layer noticing.
 *
 * Dependency rule: contracts depend on `@aikitr/types` and `@aikitr/errors`,
 * and on nothing else — not even on sibling folders inside this package.
 */

export * from './errors'
export * from './context'
export * from './provider'

export type { AuthService, OAuthRedirect, RegisterResult } from './auth/auth.service'
export type { UserService } from './user/user.service'
export type { TenantService } from './tenant/tenant.service'
export type { StorageService } from './storage/storage.service'
export type { NotificationService, NotificationListener } from './notification/notification.service'
export type { PaymentService } from './payment/payment.service'
