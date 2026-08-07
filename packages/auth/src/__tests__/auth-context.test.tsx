import { act, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { ServiceProvider } from '@aikitr/api-client'
import type {
  AuthChangeEvent,
  AuthStateListener,
  Session,
  Unsubscribe,
  UserProfile,
} from '@aikitr/types'

import { AuthProvider, useAuth, type AuthProviderProps } from '../auth-context'
import { RequirePermission } from '../guards'
import { ServicesProvider } from '../services-context'

function makeUser(role: string): UserProfile {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
    email: 'ada@example.com',
    emailVerified: true,
    displayName: 'Ada',
    avatarUrl: null,
    phone: null,
    status: 'active',
    currentTenantId: null,
    lastSignInAt: null,
    locale: 'en-US',
    metadata: { role },
    bio: null,
    jobTitle: null,
    company: null,
    timezone: null,
  }
}

function makeSession(role: string): Session {
  return {
    user: makeUser(role),
    tokens: {
      accessToken: 'token',
      refreshToken: 'refresh',
      expiresAt: '2999-01-01T00:00:00.000Z',
      tokenType: 'Bearer',
    },
    tenantId: null,
  }
}

/**
 * A hand-rolled double rather than a live Spring gateway.
 *
 * The unit under test is the context's state machine, so the fake stays
 * minimal and the assertions stay about React, not about wire behaviour —
 * that is covered by the contract suite in `@aikitr/api-client/spring`.
 */
function makeServices(overrides: Partial<ServiceProvider['auth']> = {}) {
  const listeners = new Set<AuthStateListener>()

  const auth = {
    getSession: vi.fn(async () => null),
    login: vi.fn(async () => makeSession('admin')),
    logout: vi.fn(async () => undefined),
    refreshSession: vi.fn(async () => null),
    onAuthStateChange: (listener: AuthStateListener): Unsubscribe => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    ...overrides,
  }

  const services = { name: 'spring', capabilities: {}, auth } as unknown as ServiceProvider

  return {
    services,
    auth,
    emit(event: AuthChangeEvent, session: Session | null) {
      for (const listener of listeners) listener(event, session)
    },
  }
}

function Probe() {
  const { status, user, role, error } = useAuth()
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="email">{user?.email ?? '-'}</span>
      <span data-testid="role">{role ?? '-'}</span>
      <span data-testid="error">{error?.code ?? '-'}</span>
    </div>
  )
}

function renderAuth(
  services: ServiceProvider,
  props: Omit<Partial<AuthProviderProps>, 'children'> = {}
) {
  return render(
    <ServicesProvider services={services}>
      <AuthProvider {...props}>
        <Probe />
      </AuthProvider>
    </ServicesProvider>
  )
}

describe('AuthProvider', () => {
  it('starts loading and settles on unauthenticated', async () => {
    const { services } = makeServices()
    renderAuth(services)

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'))
    expect(screen.getByTestId('role').textContent).toBe('-')
  })

  it('paints the correct state immediately when handed a server session', () => {
    const { services } = makeServices()
    renderAuth(services, { initialSession: makeSession('admin') })

    // No `waitFor`: the very first render is already authenticated. This is
    // the flash-of-signed-out fix, asserted.
    expect(screen.getByTestId('status').textContent).toBe('authenticated')
    expect(screen.getByTestId('role').textContent).toBe('admin')
  })

  it('follows provider-emitted auth events', async () => {
    const harness = makeServices()
    renderAuth(harness.services)

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'))

    act(() => {
      harness.emit('SIGNED_IN', makeSession('owner'))
    })
    expect(screen.getByTestId('email').textContent).toBe('ada@example.com')
    expect(screen.getByTestId('role').textContent).toBe('owner')

    act(() => {
      harness.emit('SIGNED_OUT', null)
    })
    expect(screen.getByTestId('status').textContent).toBe('unauthenticated')
  })

  it('reports session-expired separately from a deliberate sign-out', async () => {
    const harness = makeServices()
    const onSignedOut = vi.fn()

    render(
      <ServicesProvider services={harness.services}>
        <AuthProvider onSignedOut={onSignedOut}>
          <Probe />
        </AuthProvider>
      </ServicesProvider>
    )

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'))

    act(() => {
      harness.emit('SESSION_EXPIRED', null)
    })
    expect(onSignedOut).toHaveBeenCalledWith('session-expired')
  })

  it('does not trap the user on a spinner when bootstrap fails', async () => {
    const { services } = makeServices({
      getSession: vi.fn(async () => {
        throw new Error('network down')
      }),
    })
    renderAuth(services)

    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'))
    expect(screen.getByTestId('error').textContent).toBe('UNKNOWN')
  })

  it('unsubscribes on unmount', async () => {
    const unsubscribe = vi.fn()
    const { services } = makeServices({
      onAuthStateChange: () => unsubscribe,
    })

    const view = renderAuth(services)
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('unauthenticated'))
    view.unmount()

    expect(unsubscribe).toHaveBeenCalled()
  })
})

describe('RequirePermission', () => {
  it('renders the fallback until the role allows it', async () => {
    const { services } = makeServices()

    render(
      <ServicesProvider services={services}>
        <AuthProvider initialSession={makeSession('viewer')}>
          <RequirePermission permission="user:delete" fallback={<span>denied</span>}>
            <span>allowed</span>
          </RequirePermission>
        </AuthProvider>
      </ServicesProvider>
    )

    await waitFor(() => expect(screen.getByText('denied')).toBeDefined())
  })

  it('renders children for a permitted role', () => {
    const { services } = makeServices()

    render(
      <ServicesProvider services={services}>
        <AuthProvider initialSession={makeSession('admin')}>
          <RequirePermission permission="user:delete" fallback={<span>denied</span>}>
            <span>allowed</span>
          </RequirePermission>
        </AuthProvider>
      </ServicesProvider>
    )

    expect(screen.getByText('allowed')).toBeDefined()
  })
})
