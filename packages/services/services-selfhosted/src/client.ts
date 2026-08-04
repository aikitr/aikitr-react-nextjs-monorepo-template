import { createHttpClient, type HttpAdapter, type HttpClient } from '@aikitr/api-client'
import type { BaseProviderConfig, RequestContext } from '@aikitr/services-core'
import type { SortSpec } from '@aikitr/types'

import { mapTokens, type TokenResponseDTO } from './dto'
import { createBrowserTokenStore, type TokenStore } from './token-store'

export interface SelfhostedProviderConfig extends BaseProviderConfig {
  /** Gateway root, e.g. `https://api.example.com` or `/api`. */
  baseUrl: string
  /** Override the session store. Defaults to `localStorage` in the browser. */
  tokenStore?: TokenStore
  /** Swap fetch for axios/ofetch without touching a single service method. */
  adapter?: HttpAdapter
  /** Path of the refresh endpoint, relative to `baseUrl`. */
  refreshPath?: string
  /** Called after a failed refresh — usually `router.push('/login')`. */
  onAuthenticationLost?: () => void
  /** Extra headers, e.g. a gateway API key or an app id. */
  headers?: Record<string, string>
  requestTimeoutMs?: number
  /** OAuth2 authorization endpoint pattern; `{provider}` is substituted. */
  oauthAuthorizePath?: string
}

export interface SelfhostedContext {
  http: HttpClient
  tokens: TokenStore
  config: SelfhostedProviderConfig
}

/**
 * Build the HTTP client every self-hosted service shares.
 *
 * The interesting part is `auth`: the client knows how to attach a token and
 * how to refresh it, and `@aikitr/api-client` guarantees that ten concurrent
 * 401s trigger exactly one refresh and then replay. No service method contains
 * a single line of token handling.
 */
export function createSelfhostedContext(config: SelfhostedProviderConfig): SelfhostedContext {
  const tokens = config.tokenStore ?? createBrowserTokenStore()
  const refreshPath = config.refreshPath ?? '/auth/refresh'

  const http = createHttpClient({
    baseUrl: config.baseUrl,
    timeoutMs: config.requestTimeoutMs ?? 30_000,
    headers: {
      'Content-Type': 'application/json',
      ...config.headers,
    },
    adapter: config.adapter,
    auth: {
      getAccessToken: () => tokens.get()?.accessToken ?? null,

      async refreshAccessToken() {
        const current = tokens.get()
        if (!current?.refreshToken) return null

        // A bare client: using the main one would recurse on 401.
        const bare = createHttpClient({
          baseUrl: config.baseUrl,
          adapter: config.adapter,
          headers: { 'Content-Type': 'application/json', ...config.headers },
          retry: false,
        })

        try {
          const response = await bare.post<TokenResponseDTO>(
            refreshPath,
            { refreshToken: current.refreshToken },
            { skipAuth: true }
          )
          const next = mapTokens(response)
          tokens.set(next)
          return next.accessToken
        } catch {
          tokens.set(null)
          return null
        }
      },

      onAuthenticationLost() {
        tokens.set(null)
        config.onAuthenticationLost?.()
      },
    },
    requestInterceptors: [
      (request) => {
        // Propagate tracing and tenancy on every single call, without any
        // service method having to remember to do it.
        const meta = request.meta as { context?: RequestContext } | undefined
        const context = meta?.context
        if (!context) return request

        const headers = { ...request.headers }
        if (context.tenantId) headers['X-Tenant-Id'] = context.tenantId
        if (context.locale) headers['Accept-Language'] = context.locale
        if (context.traceId) headers['X-Trace-Id'] = context.traceId
        if (context.idempotencyKey) headers['Idempotency-Key'] = context.idempotencyKey
        if (context.accessToken) headers['Authorization'] = `Bearer ${context.accessToken}`

        return { ...request, headers }
      },
    ],
  })

  return { http, tokens, config }
}

/**
 * Turn a `RequestContext` into per-request options.
 * Every service method passes this through; nothing else touches transport.
 */
export function requestOptions(context?: RequestContext): {
  signal?: AbortSignal
  meta?: Record<string, unknown>
} {
  if (!context) return {}
  return {
    ...(context.signal ? { signal: context.signal } : {}),
    meta: { context },
  }
}

/** Domain sort specs → Spring's `sort=field,direction` repeated parameter. */
export function toSpringSort(sort?: Array<SortSpec<string>>): string[] | undefined {
  if (!sort?.length) return undefined
  return sort.map((entry) => `${entry.field},${entry.direction}`)
}

/** Domain pagination → Spring's zero-based `page` + `size`. */
export function toSpringPaging(page = 1, pageSize = 20): { page: number; size: number } {
  return {
    page: Math.max(1, page) - 1,
    size: Math.min(Math.max(1, pageSize), 100),
  }
}
