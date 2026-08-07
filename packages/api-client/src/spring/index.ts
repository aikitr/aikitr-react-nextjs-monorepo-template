/**
 * `@aikitr/api-client/spring` — the Spring Cloud implementation.
 *
 * The only import specifier in the monorepo that names a backend, and the only
 * one that exposes HTTP. Business code must never reach it: the ESLint
 * boundary rule and `scripts/check-boundaries.mjs` both fail the build unless
 * the importer is an app's composition root (`src/lib/services.ts`).
 *
 * Everything below this line speaks JSON, JWTs, RFC 7807 and Spring `Page<T>`.
 * Everything above it speaks `ServiceProvider` and `ServiceError`.
 */

export { createSpringServices } from './provider'
export { getBrowserServices, resetBrowserServices } from './singleton'

export type { SpringProviderConfig, SpringContext } from './client'
export {
  createBrowserTokenStore,
  createMemoryTokenStore,
  isExpired,
  type TokenStore,
} from './token-store'

/** Escape hatch for tests and instrumentation that need the raw error mapper. */
export { toServiceError as toSpringServiceError } from './errors'

/**
 * Transport primitives.
 *
 * Exported from `/spring` rather than the package root on purpose: a component
 * that can reach `createHttpClient` can bypass the service contract, so the
 * capability lives behind the same guarded specifier as the adapter itself.
 * The realistic use is swapping `fetch` for axios/ofetch in a composition root.
 */
export { createHttpClient, buildUrl, type HttpClient } from '../http-client'
export { fetchAdapter } from '../adapters/fetch-adapter'
export { HttpError, isHttpError, type HttpErrorKind } from '../errors'
export type {
  AuthHooks,
  ErrorInterceptor,
  HttpAdapter,
  HttpClientConfig,
  HttpMethod,
  HttpRequest,
  HttpResponse,
  RequestInterceptor,
  RequestOptions,
  ResponseInterceptor,
  RetryPolicy,
} from '../types'
