import { HttpError } from '../errors'
import type { HttpAdapter, HttpRequest, HttpResponse } from '../types'

function isBodylessMethod(method: string): boolean {
  return method === 'GET' || method === 'HEAD'
}

function serializeBody(request: HttpRequest): {
  body: BodyInit | undefined
  headers: Record<string, string>
} {
  const headers = { ...request.headers }

  if (request.body === undefined || isBodylessMethod(request.method)) {
    return { body: undefined, headers }
  }

  // Let the browser set the multipart boundary itself.
  if (
    request.body instanceof FormData ||
    request.body instanceof Blob ||
    request.body instanceof ArrayBuffer ||
    request.body instanceof URLSearchParams
  ) {
    delete headers['Content-Type']
    return { body: request.body as BodyInit, headers }
  }

  if (typeof request.body === 'string') {
    headers['Content-Type'] ??= 'text/plain;charset=UTF-8'
    return { body: request.body, headers }
  }

  headers['Content-Type'] ??= 'application/json'
  return { body: JSON.stringify(request.body), headers }
}

async function parseBody(response: Response, request: HttpRequest): Promise<unknown> {
  const type = request.responseType ?? 'auto'
  if (type === 'void' || response.status === 204 || response.status === 205) return undefined
  if (type === 'blob') return response.blob()
  if (type === 'arrayBuffer') return response.arrayBuffer()
  if (type === 'text') return response.text()

  const contentType = response.headers.get('content-type') ?? ''
  if (type === 'json' || contentType.includes('json')) {
    const text = await response.text()
    if (text.length === 0) return undefined
    try {
      return JSON.parse(text) as unknown
    } catch (cause) {
      throw new HttpError({
        kind: 'parse',
        message: 'Failed to parse JSON response',
        status: response.status,
        url: response.url,
        method: request.method,
        body: text.slice(0, 512),
        cause,
      })
    }
  }
  return response.text()
}

/**
 * The default transport: the platform `fetch`.
 *
 * No dependency, works in Node 20+, browsers, edge runtimes and RSC.
 * Timeouts are implemented by composing AbortSignals so an external
 * `signal` (React Query cancellation) still works.
 */
export const fetchAdapter: HttpAdapter = {
  name: 'fetch',

  async send(request: HttpRequest, absoluteUrl: string): Promise<HttpResponse> {
    const { body, headers } = serializeBody(request)

    const signals: AbortSignal[] = []
    if (request.signal) signals.push(request.signal)

    let timeoutSignal: AbortSignal | undefined
    if (request.timeoutMs && request.timeoutMs > 0) {
      timeoutSignal = AbortSignal.timeout(request.timeoutMs)
      signals.push(timeoutSignal)
    }

    const signal = signals.length > 1 ? AbortSignal.any(signals) : signals[0]

    let response: Response
    try {
      response = await fetch(absoluteUrl, {
        method: request.method,
        headers,
        body,
        signal,
        credentials: 'include',
      })
    } catch (cause) {
      const aborted = cause instanceof Error && cause.name === 'AbortError'
      const timedOut = cause instanceof Error && cause.name === 'TimeoutError'

      if (timedOut || (aborted && timeoutSignal?.aborted)) {
        throw new HttpError({
          kind: 'timeout',
          message: `Request timed out after ${request.timeoutMs}ms`,
          url: absoluteUrl,
          method: request.method,
          cause,
        })
      }
      if (aborted) {
        throw new HttpError({
          kind: 'aborted',
          message: 'Request was aborted',
          url: absoluteUrl,
          method: request.method,
          cause,
        })
      }
      throw new HttpError({
        kind: 'network',
        message: cause instanceof Error ? cause.message : 'Network request failed',
        url: absoluteUrl,
        method: request.method,
        cause,
      })
    }

    const data = await parseBody(response, request)

    if (!response.ok) {
      throw new HttpError({
        kind: response.status >= 500 ? 'server' : 'client',
        message: `HTTP ${response.status} ${response.statusText || ''}`.trim(),
        status: response.status,
        url: absoluteUrl,
        method: request.method,
        body: data,
        requestId: response.headers.get('x-request-id') ?? undefined,
      })
    }

    return { data, status: response.status, headers: response.headers, request }
  },
}
