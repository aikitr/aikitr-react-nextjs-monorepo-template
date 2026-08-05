import type {
  BaseProviderConfig,
  ProviderCapabilities,
  ServiceProvider,
} from '@aikitr/services-core'
import type { UserProfile } from '@aikitr/types'

import { FIREBASE_PROVIDER_NAME, toServiceError } from './errors'
import {
  createFirebaseAuthService,
  createFirebaseNotificationService,
  createFirebasePaymentService,
  createFirebaseStorageService,
  createFirebaseTenantService,
  createFirebaseUserService,
  type FirebaseStubContext,
} from './stubs'

export interface FirebaseProviderConfig extends BaseProviderConfig {
  apiKey?: string
  authDomain?: string
  projectId?: string
  storageBucket?: string
  messagingSenderId?: string
  appId?: string
  /** Point the SDKs at the local emulator suite. */
  useEmulator?: boolean
}

/**
 * Everything is `false`.
 *
 * Capabilities describe what the provider *does*, not what the vendor could
 * do. Advertising `realtime: true` on a scaffold would make the UI mount a
 * listener that never fires — the exact class of bug feature detection exists
 * to prevent. Flip these on one at a time, as each method lands.
 */
const CAPABILITIES: ProviderCapabilities = {
  realtime: false,
  fileUpload: false,
  signedUrls: false,
  multiTenancy: false,
  hostedBillingPortal: false,
  oauthProviders: [],
  rowLevelSecurity: false,
}

/**
 * Firebase provider — scaffold.
 *
 * Constructing it is safe and side-effect free; *calling* it fails with
 * `NOT_IMPLEMENTED`. That ordering matters: the composition root can build the
 * provider during a build-time render without exploding, and the failure
 * surfaces at the call site where it is actionable.
 *
 * See `stubs.ts` for the per-method mapping to Firebase primitives.
 */
export function createFirebaseServices(
  config: FirebaseProviderConfig = {}
): ServiceProvider<UserProfile> {
  const context: FirebaseStubContext = { logger: config.logger }

  config.logger?.warn(
    'The Firebase provider is a scaffold — every service call will fail with NOT_IMPLEMENTED.',
    { provider: FIREBASE_PROVIDER_NAME }
  )

  return {
    name: FIREBASE_PROVIDER_NAME,
    capabilities: CAPABILITIES,
    auth: createFirebaseAuthService(context),
    user: createFirebaseUserService(context),
    tenant: createFirebaseTenantService(context),
    storage: createFirebaseStorageService(context),
    notification: createFirebaseNotificationService(context),
    payment: createFirebasePaymentService(context),
    async dispose() {
      // Once real: `await deleteApp(app)` and detach every onSnapshot handle.
    },
  }
}

export { FIREBASE_PROVIDER_NAME, toServiceError as toFirebaseServiceError }
