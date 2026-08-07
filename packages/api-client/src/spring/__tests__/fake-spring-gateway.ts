/**
 * An in-memory stand-in for the Spring Cloud backend.
 *
 * Why this exists: the shared provider contract has to run against the
 * self-hosted adapter in CI, where there is no Java process to talk to.
 * Mocking `fetch` globally would test almost nothing — it would bypass
 * `@aikitr/api-client` entirely and therefore skip the retry, refresh and
 * error-translation layers that are the actual risk.
 *
 * So instead we drop in at the `HttpAdapter` seam. Everything above it is the
 * real code path: real interceptors, real 401-refresh collapsing, real
 * RFC 7807 parsing. The only fake part is the socket.
 *
 * The gateway deliberately speaks Spring's dialect, warts and all:
 *   - `Page<T>` with a **zero-based** `number`
 *   - `sort=field,direction` as a repeated query parameter
 *   - RFC 7807 `ProblemDetail` bodies for 4xx
 *   - the `{ code, message }` business envelope some gateways prefer
 *
 * If the adapter ever stops translating one of those, the contract suite fails.
 */

import { HttpError } from '../../errors'
import type { HttpAdapter, HttpRequest, HttpResponse } from '../../types'

import type { LoginResponseDTO, SpringPage, UserDTO } from '../dto'

export const GATEWAY_USER = {
  email: 'demo@aikitr.dev',
  password: 'demo-password',
} as const

const NOW = '2026-01-01T00:00:00.000Z'

function makeUser(index: number, overrides: Partial<UserDTO> = {}): UserDTO {
  const id = `1111111${index}-1111-4111-8111-111111111111`
  return {
    id,
    email: `user${index}@aikitr.dev`,
    emailVerified: true,
    displayName: `User ${index}`,
    avatarUrl: null,
    phone: null,
    status: 'active',
    currentTenantId: '33333333-3333-4333-8333-333333333333',
    lastSignInAt: null,
    locale: 'zh-CN',
    attributes: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

export interface GatewayCallLog {
  method: string
  path: string
  query: Record<string, unknown> | undefined
  headers: Record<string, string>
  authorization: string | undefined
}

export interface FakeGatewayOptions {
  /**
   * Expire the first access token immediately so the very next authenticated
   * call gets a 401 and has to go through the refresh flow.
   */
  expireAccessTokenImmediately?: boolean
  /** Fail the refresh endpoint, simulating a revoked refresh token. */
  rejectRefresh?: boolean
}

export interface FakeGateway {
  adapter: HttpAdapter
  /** Every request that reached the transport, in order. */
  calls: GatewayCallLog[]
  callsTo: (method: string, path: string) => GatewayCallLog[]
  reset: () => void
}

interface Session {
  accessToken: string
  refreshToken: string
  userId: string
  expired: boolean
}

/** RFC 7807, as produced by `spring-boot-starter-web` 3.x. */
function problem(
  status: number,
  detail: string,
  extra: Record<string, unknown> = {}
): HttpError['body'] {
  return {
    type: 'about:blank',
    title: detail,
    status,
    detail,
    instance: '/api',
    traceId: 'trace-0001',
    ...extra,
  }
}

function fail(request: HttpRequest, status: number, body: unknown): never {
  throw new HttpError({
    kind: status >= 500 ? 'server' : 'client',
    message: `Request failed with status ${status}`,
    status,
    url: request.url,
    method: request.method,
    body,
    requestId: 'trace-0001',
  })
}

export function createFakeSpringGateway(options: FakeGatewayOptions = {}): FakeGateway {
  // 25 users, so a default page size of 20 produces a real second page.
  let users: UserDTO[] = Array.from({ length: 25 }, (_, i) => makeUser(i + 1))
  users[0] = makeUser(1, { email: GATEWAY_USER.email, displayName: 'Demo User' })

  const sessions = new Map<string, Session>()
  const calls: GatewayCallLog[] = []
  let tokenSeq = 0

  const issueSession = (userId: string, expired: boolean): Session => {
    tokenSeq += 1
    const session: Session = {
      accessToken: `access-${tokenSeq}`,
      refreshToken: `refresh-${tokenSeq}`,
      userId,
      expired,
    }
    sessions.set(session.accessToken, session)
    return session
  }

  const loginBody = (session: Session, user: UserDTO): LoginResponseDTO => ({
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: 3600,
    tokenType: 'Bearer',
    user,
    tenantId: user.currentTenantId,
  })

  const requireSession = (request: HttpRequest): Session => {
    const header = request.headers['Authorization'] ?? request.headers['authorization']
    const token = header?.replace(/^Bearer\s+/i, '')
    const session = token ? sessions.get(token) : undefined

    if (!session || session.expired) {
      // Business-envelope flavour, to prove BUSINESS_CODE_MAP is wired up.
      fail(request, 401, problem(401, 'Token expired.', { code: 'AUTH_TOKEN_EXPIRED' }))
    }
    return session
  }

  const ok = <T>(request: HttpRequest, data: T, status = 200): HttpResponse<T> => ({
    data,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    request,
  })

  const adapter: HttpAdapter = {
    name: 'fake-spring-gateway',

    async send(request, absoluteUrl) {
      // Honour cancellation exactly like a real transport would, so the
      // contract's abort-signal assertion exercises the real code path.
      if (request.signal?.aborted) {
        throw new HttpError({
          kind: 'aborted',
          message: 'The operation was aborted.',
          url: absoluteUrl,
          method: request.method,
        })
      }

      const path = request.url.replace(/^\/+/, '/').split('?')[0] ?? request.url
      calls.push({
        method: request.method,
        path,
        query: request.query as Record<string, unknown> | undefined,
        headers: { ...request.headers },
        authorization: request.headers['Authorization'] ?? request.headers['authorization'],
      })

      const body = (request.body ?? {}) as Record<string, unknown>

      // ---- auth ------------------------------------------------------------
      if (path === '/auth/login' && request.method === 'POST') {
        const user = users.find((candidate) => candidate.email === body['email'])
        if (!user || body['password'] !== GATEWAY_USER.password) {
          fail(request, 401, problem(401, 'Bad credentials.', { code: 'AUTH_INVALID_CREDENTIALS' }))
        }
        const session = issueSession(user.id, options.expireAccessTokenImmediately === true)
        return ok(request, loginBody(session, user))
      }

      if (path === '/auth/refresh' && request.method === 'POST') {
        if (options.rejectRefresh === true) {
          fail(request, 401, problem(401, 'Refresh token revoked.'))
        }
        const previous = [...sessions.values()].find(
          (candidate) => candidate.refreshToken === body['refreshToken']
        )
        if (!previous) fail(request, 401, problem(401, 'Unknown refresh token.'))

        const user = users.find((candidate) => candidate.id === previous.userId)
        if (!user) fail(request, 401, problem(401, 'Orphaned session.'))

        // A refreshed token is never pre-expired, otherwise we would loop.
        const next = issueSession(previous.userId, false)
        return ok(request, loginBody(next, user))
      }

      if (path === '/auth/logout' && request.method === 'POST') {
        const header = request.headers['Authorization'] ?? request.headers['authorization']
        const token = header?.replace(/^Bearer\s+/i, '')
        if (token) sessions.delete(token)
        return ok(request, undefined, 204)
      }

      if (path === '/auth/me' && request.method === 'GET') {
        const session = requireSession(request)
        const user = users.find((candidate) => candidate.id === session.userId)
        if (!user) fail(request, 404, problem(404, 'User not found.'))
        return ok(request, user)
      }

      // ---- users -----------------------------------------------------------
      if (path === '/users' && request.method === 'GET') {
        requireSession(request)
        const query = (request.query ?? {}) as Record<string, unknown>
        const pageNumber = Number(query['page'] ?? 0)
        const size = Number(query['size'] ?? 20)

        const keyword = typeof query['keyword'] === 'string' ? query['keyword'] : undefined
        const filtered = keyword
          ? users.filter((candidate) => candidate.email.includes(keyword))
          : users

        const start = pageNumber * size
        const content = filtered.slice(start, start + size)
        const totalPages = Math.max(1, Math.ceil(filtered.length / size))

        const page: SpringPage<UserDTO> = {
          content,
          totalElements: filtered.length,
          totalPages,
          number: pageNumber, // zero-based, on purpose
          size,
          first: pageNumber === 0,
          last: pageNumber >= totalPages - 1,
        }
        return ok(request, page)
      }

      if (path === '/users' && request.method === 'POST') {
        requireSession(request)
        const email = String(body['email'] ?? '')

        if (users.some((candidate) => candidate.email === email)) {
          fail(request, 409, problem(409, 'Email already taken.', { code: 'USER_ALREADY_EXISTS' }))
        }
        if (!email.includes('@')) {
          // Spring's MethodArgumentNotValidException shape.
          fail(
            request,
            400,
            problem(400, 'Validation failed.', {
              errors: [{ field: 'email', defaultMessage: 'must be a well-formed email address' }],
            })
          )
        }

        const created = makeUser(users.length + 1, {
          email,
          displayName: (body['displayName'] as string | undefined) ?? null,
        })
        users = [...users, created]
        return ok(request, created, 201)
      }

      const profileMe = path === '/users/me/profile'
      if (profileMe && request.method === 'GET') {
        const session = requireSession(request)
        const user = users.find((candidate) => candidate.id === session.userId)
        if (!user) fail(request, 404, problem(404, 'User not found.'))
        return ok(request, user)
      }

      if (profileMe && request.method === 'PATCH') {
        const session = requireSession(request)
        const index = users.findIndex((candidate) => candidate.id === session.userId)
        if (index < 0) fail(request, 404, problem(404, 'User not found.'))
        const updated = {
          ...users[index]!,
          ...body,
          updatedAt: new Date().toISOString(),
        } as UserDTO
        users = users.map((candidate, i) => (i === index ? updated : candidate))
        return ok(request, updated)
      }

      const userMatch = /^\/users\/([^/]+)(\/profile)?$/.exec(path)
      if (userMatch) {
        requireSession(request)
        const id = userMatch[1]!
        const index = users.findIndex((candidate) => candidate.id === id)

        if (request.method === 'DELETE') {
          if (index < 0)
            fail(request, 404, problem(404, 'User not found.', { code: 'USER_NOT_FOUND' }))
          users = users.filter((_, i) => i !== index)
          return ok(request, undefined, 204)
        }

        if (index < 0) {
          fail(request, 404, problem(404, 'User not found.', { code: 'USER_NOT_FOUND' }))
        }
        return ok(request, users[index]!)
      }

      // ---- notifications ---------------------------------------------------
      if (path === '/notifications/unread-count' && request.method === 'GET') {
        requireSession(request)
        return ok(request, { count: 3 })
      }

      fail(request, 404, problem(404, `No handler for ${request.method} ${path}`))
    },
  }

  return {
    adapter,
    calls,
    callsTo: (method, path) =>
      calls.filter((entry) => entry.method === method && entry.path === path),
    reset: () => {
      calls.length = 0
    },
  }
}
