import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HttpError } from '../errors'
import { buildUrl, createHttpClient } from '../http-client'
import type { HttpAdapter, HttpRequest, HttpResponse } from '../types'

interface StubCall {
  request: HttpRequest
  url: string
}

function createStubAdapter(
  handler: (call: StubCall, attempt: number) => HttpResponse | Promise<HttpResponse>
): { adapter: HttpAdapter; calls: StubCall[] } {
  const calls: StubCall[] = []
  const adapter: HttpAdapter = {
    name: 'stub',
    async send(request, url) {
      calls.push({ request, url })
      return handler({ request, url }, calls.length)
    },
  }
  return { adapter, calls }
}

function okResponse(data: unknown, request: HttpRequest): HttpResponse {
  return { data, status: 200, headers: new Headers(), request }
}

describe('buildUrl', () => {
  it('joins base and path without duplicate slashes', () => {
    expect(buildUrl('https://api.test/', '/v1/users')).toBe('https://api.test/v1/users')
  })

  it('serializes query params and drops empty values', () => {
    const url = buildUrl('https://api.test', 'users', {
      page: 2,
      search: '',
      active: true,
      status: ['a', 'b'],
      missing: undefined,
    })
    expect(url).toBe('https://api.test/users?page=2&active=true&status=a&status=b')
  })

  it('passes absolute urls through', () => {
    expect(buildUrl('https://api.test', 'https://cdn.test/file.png')).toBe(
      'https://cdn.test/file.png'
    )
  })
})

describe('createHttpClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('attaches the bearer token', async () => {
    const { adapter, calls } = createStubAdapter(({ request }) => okResponse({ id: '1' }, request))
    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      auth: { getAccessToken: () => 'token-123' },
    })

    await client.get('/users/1')
    expect(calls[0]?.request.headers['Authorization']).toBe('Bearer token-123')
  })

  it('skips auth when asked', async () => {
    const { adapter, calls } = createStubAdapter(({ request }) => okResponse(null, request))
    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      auth: { getAccessToken: () => 'token-123' },
    })

    await client.post('/auth/login', { email: 'a@b.c' }, { skipAuth: true })
    expect(calls[0]?.request.headers['Authorization']).toBeUndefined()
  })

  it('refreshes the token once on 401 and replays the request', async () => {
    let token = 'expired'
    const { adapter, calls } = createStubAdapter(({ request }) => {
      if (request.headers['Authorization'] === 'Bearer expired') {
        throw new HttpError({ kind: 'client', message: 'unauthorized', status: 401 })
      }
      return okResponse({ ok: true }, request)
    })

    const refresh = vi.fn(async () => {
      token = 'fresh'
      return token
    })

    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      auth: { getAccessToken: () => token, refreshAccessToken: refresh },
    })

    await expect(client.get('/me')).resolves.toEqual({ ok: true })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(calls).toHaveLength(2)
  })

  it('collapses concurrent 401s into a single refresh', async () => {
    let token = 'expired'
    const { adapter } = createStubAdapter(({ request }) => {
      if (request.headers['Authorization'] === 'Bearer expired') {
        throw new HttpError({ kind: 'client', message: 'unauthorized', status: 401 })
      }
      return okResponse({ ok: true }, request)
    })

    const refresh = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      token = 'fresh'
      return token
    })

    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      auth: { getAccessToken: () => token, refreshAccessToken: refresh },
    })

    await Promise.all([client.get('/a'), client.get('/b'), client.get('/c')])
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('signs the user out when refreshing fails', async () => {
    const { adapter } = createStubAdapter(() => {
      throw new HttpError({ kind: 'client', message: 'unauthorized', status: 401 })
    })
    const onAuthenticationLost = vi.fn()

    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      retry: false,
      auth: {
        getAccessToken: () => 'expired',
        refreshAccessToken: async () => null,
        onAuthenticationLost,
      },
    })

    await expect(client.get('/me')).rejects.toBeInstanceOf(HttpError)
    expect(onAuthenticationLost).toHaveBeenCalledTimes(1)
  })

  it('retries idempotent requests on 5xx but not POST', async () => {
    const { adapter: getAdapter, calls: getCalls } = createStubAdapter(({ request }, attempt) => {
      if (attempt < 3) throw new HttpError({ kind: 'server', message: 'boom', status: 503 })
      return okResponse('recovered', request)
    })
    const getClient = createHttpClient({
      baseUrl: 'https://api.test',
      adapter: getAdapter,
      retry: { retries: 3, baseDelayMs: 1 },
    })
    await expect(getClient.get('/flaky')).resolves.toBe('recovered')
    expect(getCalls).toHaveLength(3)

    const { adapter: postAdapter, calls: postCalls } = createStubAdapter(() => {
      throw new HttpError({ kind: 'server', message: 'boom', status: 503 })
    })
    const postClient = createHttpClient({
      baseUrl: 'https://api.test',
      adapter: postAdapter,
      retry: { retries: 3, baseDelayMs: 1 },
    })
    await expect(postClient.post('/orders', {})).rejects.toBeInstanceOf(HttpError)
    expect(postCalls).toHaveLength(1)
  })

  it('does not retry 4xx', async () => {
    const { adapter, calls } = createStubAdapter(() => {
      throw new HttpError({ kind: 'client', message: 'bad request', status: 400 })
    })
    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      retry: { retries: 3, baseDelayMs: 1 },
    })

    await expect(client.get('/bad')).rejects.toMatchObject({ status: 400 })
    expect(calls).toHaveLength(1)
  })

  it('runs request and error interceptors', async () => {
    const { adapter, calls } = createStubAdapter(() => {
      throw new HttpError({ kind: 'client', message: 'nope', status: 400 })
    })
    const errorInterceptor = vi.fn((error: HttpError) => error)

    const client = createHttpClient({
      baseUrl: 'https://api.test',
      adapter,
      retry: false,
      requestInterceptors: [
        (request) => ({ ...request, headers: { ...request.headers, 'X-Tenant': 't-1' } }),
      ],
      errorInterceptors: [errorInterceptor],
    })

    await expect(client.get('/x')).rejects.toBeInstanceOf(HttpError)
    expect(calls[0]?.request.headers['X-Tenant']).toBe('t-1')
    expect(errorInterceptor).toHaveBeenCalledTimes(1)
  })
})
