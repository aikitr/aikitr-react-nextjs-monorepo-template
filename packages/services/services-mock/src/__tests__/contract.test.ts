import { describeProviderContract } from '@aikitr/services-core/testing'
import { describe, expect, it } from 'vitest'

import { createMockServices, DEMO_CREDENTIALS } from '../index'

// The shared contract suite — the exact same one every other provider runs.
describeProviderContract('mock', {
  createProvider: () => createMockServices(),
  knownUser: { email: DEMO_CREDENTIALS.email, password: DEMO_CREDENTIALS.password },
})

describe('mock provider extras', () => {
  it('emits realtime notifications to subscribers', async () => {
    const services = createMockServices()
    await services.auth.login(DEMO_CREDENTIALS)

    const received: string[] = []
    const unsubscribe = services.notification.subscribe?.((notification) => {
      received.push(notification.title)
    })

    await services.notification.send({
      recipientIds: ['22222222-2222-4222-8222-222222222222'],
      channel: 'in_app',
      title: 'Deployment finished',
    })

    expect(received).toEqual(['Deployment finished'])
    unsubscribe?.()
    await services.dispose?.()
  })

  it('keeps unread counts consistent after marking as read', async () => {
    const services = createMockServices()
    await services.auth.login(DEMO_CREDENTIALS)

    const before = await services.notification.getUnreadCount()
    const page = await services.notification.list({ filters: { unreadOnly: true } })
    const first = page.items[0]
    expect(first).toBeDefined()

    await services.notification.markAsRead(first!.id)
    await expect(services.notification.getUnreadCount()).resolves.toBe(before - 1)
  })

  it('rejects weak passwords with field-level violations', async () => {
    const services = createMockServices()
    const error = await services.auth
      .register({ email: 'new@aikitr.dev', password: 'short' })
      .catch((caught: unknown) => caught)

    expect(error).toMatchObject({ code: 'VALIDATION_FAILED' })
    expect((error as { violations: Array<{ field: string }> }).violations[0]?.field).toBe('password')
  })
})
