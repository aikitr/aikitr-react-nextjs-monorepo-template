import { isServiceError, type ServiceError } from '@aikitr/services-core'
import { describeProviderContract } from '@aikitr/services-core/testing'
import { beforeEach, describe, expect, it } from 'vitest'

import { createMemoryTokenStore, createSelfhostedServices } from '../index'
import { createFakeSpringGateway, GATEWAY_USER } from './fake-spring-gateway'

/**
 * The self-hosted adapter runs the *same* contract suite as the mock and
 * Supabase adapters. That is the whole point: if this file passes, an app can
 * be pointed at a Spring backend by editing one environment variable.
 */
describeProviderContract('selfhosted', {
  createProvider: () =>
    createSelfhostedServices({
      baseUrl: 'https://gateway.test/api',
      adapter: createFakeSpringGateway().adapter,
      tokenStore: createMemoryTokenStore(),
    }),
  knownUser: { email: GATEWAY_USER.email, password: GATEWAY_USER.password },
  // The fake gateway only implements auth + users; the remaining namespaces
  // are exercised by their own unit tests rather than the shared contract.
  skip: ['tenant', 'storage', 'notification', 'payment'],
})

/**
 * Beyond the shared contract: the translation layer that is unique to Spring.
 * These are the bugs that actually happen when someone swaps backends.
 */
describe('selfhosted translation layer', () => {
  let gateway: ReturnType<typeof createFakeSpringGateway>

  const build = (options: Parameters<typeof createFakeSpringGateway>[0] = {}) => {
    gateway = createFakeSpringGateway(options)
    return createSelfhostedServices({
      baseUrl: 'https://gateway.test/api',
      adapter: gateway.adapter,
      tokenStore: createMemoryTokenStore(),
    })
  }

  beforeEach(() => {
    gateway = createFakeSpringGateway()
  })

  it('converts Spring zero-based pages into one-based domain pages', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    const page = await services.user.list({ page: 2, pageSize: 10 })

    // The gateway was asked for page 1 (zero-based)...
    expect(gateway.callsTo('GET', '/users').at(-1)?.query).toMatchObject({ page: 1, size: 10 })
    // ...and the caller gets page 2 back, never the off-by-one.
    expect(page.pageInfo.page).toBe(2)
    expect(page.pageInfo.total).toBe(25)
    expect(page.pageInfo.totalPages).toBe(3)
    expect(page.items).toHaveLength(10)
  })

  it('translates domain sort specs into Spring `field,direction` parameters', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    await services.user.list({ sort: [{ field: 'email', direction: 'asc' }] })

    expect(gateway.callsTo('GET', '/users').at(-1)?.query?.['sort']).toEqual(['email,asc'])
  })

  it('clamps the page size instead of letting a caller ask for 10 000 rows', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    await services.user.list({ pageSize: 10_000 })

    expect(gateway.callsTo('GET', '/users').at(-1)?.query).toMatchObject({ size: 100 })
  })

  it('collapses concurrent 401s into a single refresh and replays the requests', async () => {
    // The server considers the issued access token already revoked, so every
    // authenticated call comes back 401 until the client refreshes.
    const services = build({ expireAccessTokenImmediately: true })
    await services.auth.login(GATEWAY_USER)
    gateway.reset()

    const results = await Promise.all([
      services.user.list({ pageSize: 5 }),
      services.user.list({ pageSize: 5 }),
      services.user.getProfile(),
    ])

    // All three succeeded...
    expect(results[0].items.length).toBe(5)
    expect(results[2].email).toBe(GATEWAY_USER.email)
    // ...off the back of exactly one refresh, not three.
    expect(gateway.callsTo('POST', '/auth/refresh')).toHaveLength(1)
  })

  it('signs the caller out when the refresh token is rejected', async () => {
    const services = build({ expireAccessTokenImmediately: true, rejectRefresh: true })
    await services.auth.login(GATEWAY_USER)

    // A dead session must surface as `null`, never as an exception.
    await expect(services.auth.getCurrentUser()).resolves.toBeNull()
  })

  it('maps RFC 7807 validation problems onto field violations', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    const error = (await services.user
      .create({ email: 'not-an-email' })
      .catch((caught: unknown) => caught)) as ServiceError

    expect(isServiceError(error)).toBe(true)
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.violations).toEqual([
      { field: 'email', message: 'must be a well-formed email address' },
    ])
  })

  it('maps the business-code envelope onto the shared error vocabulary', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    const error = (await services.user
      .create({ email: GATEWAY_USER.email })
      .catch((caught: unknown) => caught)) as ServiceError

    // `USER_ALREADY_EXISTS` is a Spring-specific string; the app only ever
    // sees `CONFLICT`.
    expect(error.code).toBe('CONFLICT')
    expect(error.provider).toBe('selfhosted')
    expect(error.details?.['businessCode']).toBe('USER_ALREADY_EXISTS')
  })

  it('propagates the request context as gateway headers', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    await services.user.list(
      {},
      {
        tenantId: '33333333-3333-4333-8333-333333333333',
        locale: 'zh-CN',
        traceId: 'trace-abc',
      }
    )

    const headers = gateway.callsTo('GET', '/users').at(-1)?.headers ?? {}
    expect(headers['X-Tenant-Id']).toBe('33333333-3333-4333-8333-333333333333')
    expect(headers['Accept-Language']).toBe('zh-CN')
    expect(headers['X-Trace-Id']).toBe('trace-abc')
  })

  it('forwards an idempotency key on non-idempotent writes', async () => {
    const services = build()
    await services.auth.login(GATEWAY_USER)

    await services.user.create({ email: 'brand-new@aikitr.dev' }, { idempotencyKey: 'key-123' })

    expect(gateway.callsTo('POST', '/users').at(-1)?.headers['Idempotency-Key']).toBe('key-123')
  })

  it('declares SSE-backed realtime and a WeChat-capable OAuth list', () => {
    const services = build()

    // Supabase cannot do WeChat; a self-hosted gateway can. The UI reads this
    // list instead of hard-coding provider names.
    expect(services.capabilities.realtime).toBe(true)
    expect(services.capabilities.oauthProviders).toContain('wechat')
    expect(services.capabilities.rowLevelSecurity).toBe(false)
  })
})
