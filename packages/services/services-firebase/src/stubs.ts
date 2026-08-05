import {
  ServiceError,
  type AuthService,
  type NotificationService,
  type PaymentService,
  type ServiceLogger,
  type StorageService,
  type TenantService,
  type UserService,
} from '@aikitr/services-core'
import type { Unsubscribe, UserProfile } from '@aikitr/types'

import { FIREBASE_PROVIDER_NAME, unsupported } from './errors'

/**
 * Firebase adapter — scaffold.
 *
 * Why this package exists while empty:
 *
 * 1. It proves the abstraction is real. A contract only earns its keep if a
 *    third backend can be slotted in without touching a line of feature code.
 *    The factory's union already includes `'firebase'`; this package is what
 *    makes that type honest.
 * 2. It is the implementation checklist. Every method below names the exact
 *    Firebase primitive that satisfies it, so the work is transcription
 *    rather than design.
 *
 * Every method fails with `NOT_IMPLEMENTED` — loudly and consistently — rather
 * than returning empty data. Silent empties are how a half-finished provider
 * ships to production and looks like a data-loss bug.
 *
 * Firebase-specific gaps to resolve before implementing:
 * - **Multi-tenancy**: Firebase has no tenant primitive outside Identity
 *   Platform (GCIP). Model tenants as a `tenants/{id}` collection plus custom
 *   claims, or accept single-tenant and return one fixed tenant.
 * - **Billing**: no native billing. The realistic path is the Stripe extension
 *   (`firestore-stripe-payments`), which mirrors subscriptions into Firestore.
 * - **Server-side listing/search**: Firestore cannot do `ILIKE`. User search
 *   needs Algolia/Typesense mirroring or a Cloud Function.
 */
export interface FirebaseStubContext {
  logger?: ServiceLogger | undefined
}

function warnOnce(context: FirebaseStubContext, message: string): void {
  context.logger?.warn(message, { provider: FIREBASE_PROVIDER_NAME })
}

export function createFirebaseAuthService(
  context: FirebaseStubContext
): AuthService<UserProfile> {
  return {
    // signInWithEmailAndPassword(auth, email, password)
    login: () => unsupported('auth.login'),
    // signInWithRedirect(auth, new GithubAuthProvider()) — note Firebase
    // navigates itself, so the adapter must reconcile that with our
    // "return the URL, let the caller decide" contract.
    loginWithOAuth: () => unsupported('auth.loginWithOAuth'),
    // getRedirectResult(auth)
    handleAuthCallback: () => unsupported('auth.handleAuthCallback'),
    // signOut(auth)
    logout: () => unsupported('auth.logout'),
    // createUserWithEmailAndPassword + sendEmailVerification
    register: () => unsupported('auth.register'),
    // auth.currentUser + a `users/{uid}` Firestore read for the profile half
    getCurrentUser: () => unsupported('auth.getCurrentUser'),
    // auth.currentUser.getIdTokenResult() — claims carry role and tenant
    getSession: () => unsupported('auth.getSession'),
    // getIdToken(true) — Firebase refreshes transparently; this forces it
    refreshSession: () => unsupported('auth.refreshSession'),
    // sendPasswordResetEmail(auth, email)
    requestPasswordReset: () => unsupported('auth.requestPasswordReset'),
    // updatePassword(user, next) — may throw `requires-recent-login`
    updatePassword: () => unsupported('auth.updatePassword'),

    /**
     * Deliberately a no-op instead of a throw.
     *
     * Providers are wired at the composition root, and an auth listener is
     * mounted by the root layout on every page. Throwing here would take the
     * whole app down at import time; returning a dead subscription degrades to
     * "permanently signed out", which is the truth for a stub.
     */
    onAuthStateChange: (): Unsubscribe => {
      warnOnce(context, 'auth.onAuthStateChange is a no-op: the Firebase provider is a scaffold.')
      return () => undefined
    },
  }
}

export function createFirebaseUserService(
  _context: FirebaseStubContext
): UserService<UserProfile> {
  return {
    // getDoc(doc(db, 'users', uid))
    getProfile: () => unsupported('user.getProfile'),
    // updateDoc + updateProfile(auth.currentUser) to keep both copies in sync
    updateProfile: () => unsupported('user.updateProfile'),
    getById: () => unsupported('user.getById'),
    // query(collection(db,'users'), where(...), orderBy(...), limit(n))
    // Cursor-based: Firestore has no OFFSET, so `page` must be translated to
    // `startAfter(cursor)` — see the Paginated mapping notes in ARCHITECTURE.
    list: () => unsupported('user.list'),
    // Admin SDK only — must go through a Cloud Function (callable).
    create: () => unsupported('user.create'),
    remove: () => unsupported('user.remove'),
  }
}

export function createFirebaseTenantService(_context: FirebaseStubContext): TenantService {
  return {
    getCurrent: () => unsupported('tenant.getCurrent'),
    getById: () => unsupported('tenant.getById'),
    getBySlug: () => unsupported('tenant.getBySlug'),
    list: () => unsupported('tenant.list'),
    create: () => unsupported('tenant.create'),
    update: () => unsupported('tenant.update'),
    listMembers: () => unsupported('tenant.listMembers'),
    // Custom claims are set with the Admin SDK → callable Cloud Function.
    inviteMember: () => unsupported('tenant.inviteMember'),
    removeMember: () => unsupported('tenant.removeMember'),
    // Re-mint claims, then force `getIdToken(true)` so rules see the new tenant.
    switchTenant: () => unsupported('tenant.switchTenant'),
  }
}

export function createFirebaseStorageService(_context: FirebaseStubContext): StorageService {
  return {
    // uploadBytesResumable(ref(storage, path), file)
    upload: () => unsupported('storage.upload'),
    // getBlob(ref) — or getDownloadURL + fetch when CORS allows
    download: () => unsupported('storage.download'),
    // deleteObject(ref)
    remove: () => unsupported('storage.remove'),

    /**
     * Synchronous by contract, so this throws rather than rejects.
     *
     * It is also the one method Firebase genuinely cannot satisfy: download
     * URLs embed a generated token and must be fetched asynchronously
     * (`getDownloadURL`). An implementer has two honest options — front the
     * bucket with a CDN and build the URL, or keep throwing here and rely on
     * `createSignedUrl`.
     */
    getPublicUrl: (): string => {
      throw ServiceError.notImplemented('storage.getPublicUrl', FIREBASE_PROVIDER_NAME)
    },

    // getDownloadURL(ref) — note Firebase tokens do not expire, so honouring
    // `expiresIn` requires V4 signed URLs from the Admin SDK.
    createSignedUrl: () => unsupported('storage.createSignedUrl'),
    // listAll(ref) / list(ref, { maxResults, pageToken })
    list: () => unsupported('storage.list'),
  }
}

export function createFirebaseNotificationService(
  _context: FirebaseStubContext
): NotificationService {
  return {
    list: () => unsupported('notification.list'),
    // getCountFromServer(query(...)) — aggregation query, avoids reading docs
    getUnreadCount: () => unsupported('notification.getUnreadCount'),
    markAsRead: () => unsupported('notification.markAsRead'),
    // writeBatch — Firestore caps a batch at 500 writes; chunk accordingly.
    markAllAsRead: () => unsupported('notification.markAllAsRead'),
    // Cloud Function + FCM for push.
    send: () => unsupported('notification.send'),

    /**
     * `subscribe` is intentionally absent rather than stubbed.
     *
     * The interface marks it optional precisely so callers feature-detect.
     * Omitting it — with `capabilities.realtime: false` — is the correct way
     * to say "no realtime here", and it is what keeps the UI from wiring a
     * listener that can never fire. (Once implemented: `onSnapshot`.)
     */
  }
}

export function createFirebasePaymentService(_context: FirebaseStubContext): PaymentService {
  return {
    // `products` collection written by the Stripe extension
    listPlans: () => unsupported('payment.listPlans'),
    getSubscription: () => unsupported('payment.getSubscription'),
    // Write to `customers/{uid}/checkout_sessions`, then await the extension
    // to populate `url` on the same document via onSnapshot.
    createCheckoutSession: () => unsupported('payment.createCheckoutSession'),
    cancelSubscription: () => unsupported('payment.cancelSubscription'),
    listInvoices: () => unsupported('payment.listInvoices'),
    // Omitted, matching `capabilities.hostedBillingPortal: false`.
  }
}
