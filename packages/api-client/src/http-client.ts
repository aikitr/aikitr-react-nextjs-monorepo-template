import { singleFlight, sleep } from '@aikitr/utils'

import { fetchAdapter } from './adapters/fetch-adapter'
import { HttpError, isHttpError } from './errors'
import type {
  HttpClientConfig,
  HttpMethod,
  HttpRequest,
  HttpResponse,
  QueryValue,
  RequestOptions,
  RetryPolicy,
} from './types'

const DEFAULT_RETRY: Required<Omit<RetryPolicy, 'methods'>> & { methods: HttpMethod[] } = {
  retries: 2,
  baseDelayMs: 300,
  maxDelayMs: 4_000,
  methods: ['GET', 'HEAD', 'PUT', 'DELETE'],
}

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryValue>
): string {
  const isAbsolute = /^https?:\/\//i.test(path)
  const base = baseUrl.replace(/\/+$/, '')
  const suffix = path.replace(/^\/+/, '')
  let url = isAbsolute ? path : `${base}/${suffix}`

  if (query) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      if (Array.isArray(value)) {
        for (const item of value) params.append(key, String(item))
      } else {
        params.append(key, String(value))
      }
    }
    const serialized = params.toString()
    if (serialized) url += (url.includes('?') ? '&' : '?') + serialized
  }

  return url
}

export interface HttpClient {
  request: <T>(request: Omit<HttpRequest, 'headers'> & { headers?: Record<string, string> }) => Promise<T>
  raw: <T>(request: Omit<HttpRequest, 'headers'> & { headers?: Record<string, string> }) => Promise<HttpResponse<T>>
  get: <T>(url: string, options?: RequestOptions) => Promise<T>
  post: <T>(url: string, body?: unknown, options?: RequestOptions) => Promise<T>
  put: <T>(url: string, body?: unknown, options?: RequestOptions) => Promise<T>
  patch: <T>(url: string, body?: unknown, options?: RequestOptions) => Promise<T>
  delete: <T>(url: string, options?: RequestOptions) => Promise<T>
  /** Derive a client that shares interceptors but overrides some config. */
  extend: (overrides: Partial<HttpClientConfig>) => HttpClient
}

/**
 * The single HTTP entry point for every self-hosted provider.
 *
 * Responsibilities, in order: build URL → run request interceptors →
 * attach auth → send → retry on transient failure → refresh token on 401 and
 * replay once → run response/error interceptors.
 */
export function createHttpClient(config: HttpClientConfig): HttpClient {
  const adapter = config.adapter ?? fetchAdapter
  const retryPolicy =
    config.retry === false ? null : { ...DEFAULT_RETRY, ...(config.retry ?? {}) }

  // One refresh at a time, no matter how many requests hit 401 simultaneously.
  const refreshToken = config.auth?.refreshAccessToken
    ? singleFlight(config.auth.refreshAccessToken)
    : null

  async function attachAuth(request: HttpRequest): Promise<HttpRequest> {
    if (request.skipAuth || !config.auth) return request
    const token = await config.auth.getAccessToken()
    if (!token) return request

    const headerName = config.auth.headerName ?? 'Authorization'
    const scheme = config.auth.scheme ?? 'Bearer'
    return {
      ...request,
      headers: {
        ...request.headers,
        [headerName]: scheme ? `${scheme} ${token}` : token,
      },
    }
  }

  async function runOnce(request: HttpRequest): Promise<HttpResponse> {
    const authorized = await attachAuth(request)
    const absoluteUrl = buildUrl(config.baseUrl, authorized.url, authorized.query)
    return adapter.send(authorized, absoluteUrl)
  }

  async function execute(input: Omit<HttpRequest, 'headers'> & { headers?: Record<string, string> }) {
    const startedAt = Date.now()

    let request: HttpRequest = {
      ...input,
      headers: {
        Accept: 'application/json',
        ...config.headers,
        ...input.headers,
      },
      timeoutMs: input.timeoutMs ?? config.timeoutMs ?? 30_000,
    }

    for (const interceptor of config.requestInterceptors ?? []) {
      request = await interceptor(request)
    }

    const canRetry =
      retryPolicy !== null && !request.skipRetry && retryPolicy.methods.includes(request.method)
    const maxAttempts = canRetry ? retryPolicy.retries + 1 : 1

    let hasRefreshed = false
    let attempt = 0

    for (;;) {
      try {
        let response = await runOnce(request)

        for (const interceptor of config.responseInterceptors ?? []) {
          response = await interceptor(response)
        }

        config.onRequestFinished?.({
          request,
          status: response.status,
          durationMs: Date.now() - startedAt,
        })
        return response
      } catch (caught) {
        const error = isHttpError(caught)
          ? caught
          : new HttpError({
              kind: 'network',
              message: caught instanceof Error ? caught.message : String(caught),
              method: request.method,
              url: request.url,
              cause: caught,
            })

        // 401 → refresh once, then replay the original request.
        if (error.isUnauthorized && refreshToken && !hasRefreshed && !request.skipAuth) {
          hasRefreshed = true
          const newToken = await refreshToken().catch(() => null)
          if (newToken) continue
          await config.auth?.onAuthenticationLost?.()
        }

        attempt += 1
        if (attempt < maxAttempts && error.isRetryable) {
          const exponential = Math.min(
            retryPolicy!.baseDelayMs * 2 ** (attempt - 1),
            retryPolicy!.maxDelayMs
          )
          await sleep(Math.round(Math.random() * exponential), request.signal)
          continue
        }

        let finalError = error
        for (const interceptor of config.errorInterceptors ?? []) {
          finalError = await interceptor(finalError)
        }

        config.onRequestFinished?.({
          request,
          status: finalError.status,
          durationMs: Date.now() - startedAt,
          error: finalError,
        })
        throw finalError
      }
    }
  }

  const client: HttpClient = {
    raw: async <T,>(input: Omit<HttpRequest, 'headers'> & { headers?: Record<string, string> }) =>
      (await execute(input)) as HttpResponse<T>,

    request: async <T,>(input: Omit<HttpRequest, 'headers'> & { headers?: Record<string, string> }) =>
      (await execute(input)).data as T,

    get: <T,>(url: string, options?: RequestOptions) =>
      client.request<T>({ ...options, method: 'GET', url }),

    post: <T,>(url: string, body?: unknown, options?: RequestOptions) =>
      client.request<T>({ ...options, method: 'POST', url, body }),

    put: <T,>(url: string, body?: unknown, options?: RequestOptions) =>
      client.request<T>({ ...options, method: 'PUT', url, body }),

    patch: <T,>(url: string, body?: unknown, options?: RequestOptions) =>
      client.request<T>({ ...options, method: 'PATCH', url, body }),

    delete: <T,>(url: string, options?: RequestOptions) =>
      client.request<T>({ ...options, method: 'DELETE', url }),

    extend: (overrides) => createHttpClient({ ...config, ...overrides }),
  }

  return client
}
