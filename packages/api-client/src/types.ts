import type { HttpError } from './errors'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD'

export type QueryValue = string | number | boolean | null | undefined | Array<string | number>

export interface HttpRequest {
  method: HttpMethod
  /** Path relative to `baseUrl`, or an absolute URL. */
  url: string
  query?: Record<string, QueryValue>
  headers: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  timeoutMs?: number
  /** How to interpret the response body. `auto` sniffs the content-type. */
  responseType?: 'auto' | 'json' | 'text' | 'blob' | 'arrayBuffer' | 'void'
  /** Skip the Authorization header (login endpoints, public assets). */
  skipAuth?: boolean
  /** Skip automatic retries for this call (non-idempotent operations). */
  skipRetry?: boolean
  /** Free-form metadata for interceptors. */
  meta?: Record<string, unknown>
}

export interface HttpResponse<T = unknown> {
  data: T
  status: number
  headers: Headers
  request: HttpRequest
}

/**
 * Transport abstraction.
 *
 * Swapping fetch for axios/ofetch is a one-line change at the call site,
 * and nothing above this interface has to know.
 */
export interface HttpAdapter {
  readonly name: string
  send: (request: HttpRequest, absoluteUrl: string) => Promise<HttpResponse>
}

export type RequestInterceptor = (request: HttpRequest) => HttpRequest | Promise<HttpRequest>

export type ResponseInterceptor = <T>(
  response: HttpResponse<T>
) => HttpResponse<T> | Promise<HttpResponse<T>>

export type ErrorInterceptor = (error: HttpError) => Promise<never> | Promise<HttpError> | HttpError

export interface AuthHooks {
  /** Return the current access token, or null when signed out. */
  getAccessToken: () => string | null | Promise<string | null>
  /**
   * Refresh the session and return the new access token.
   * Concurrent 401s are collapsed into a single call to this function.
   */
  refreshAccessToken?: () => Promise<string | null>
  /** Called when refreshing failed and the user must sign in again. */
  onAuthenticationLost?: () => void | Promise<void>
  /** Header name; Spring gateways sometimes want something other than Authorization. */
  headerName?: string
  scheme?: string
}

export interface RetryPolicy {
  retries: number
  baseDelayMs?: number
  maxDelayMs?: number
  /** Only these methods are retried by default — POST is deliberately excluded. */
  methods?: HttpMethod[]
}

export interface HttpClientConfig {
  baseUrl: string
  headers?: Record<string, string>
  timeoutMs?: number
  adapter?: HttpAdapter
  auth?: AuthHooks
  retry?: RetryPolicy | false
  requestInterceptors?: RequestInterceptor[]
  responseInterceptors?: ResponseInterceptor[]
  errorInterceptors?: ErrorInterceptor[]
  /** Called for every finished request — wire your APM here. */
  onRequestFinished?: (info: {
    request: HttpRequest
    status?: number
    durationMs: number
    error?: HttpError
  }) => void
}

export type RequestOptions = Omit<HttpRequest, 'method' | 'url' | 'headers'> & {
  headers?: Record<string, string>
}
