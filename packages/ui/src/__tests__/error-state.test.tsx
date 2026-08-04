import { ServiceError } from '@aikitr/services-core'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { describeError, ErrorState } from '../composites/error-state'

describe('describeError', () => {
  it('maps every ServiceError code to distinct copy', () => {
    const forbidden = describeError(new ServiceError({ code: 'FORBIDDEN', message: 'nope' }))
    const notFound = describeError(new ServiceError({ code: 'NOT_FOUND', message: 'gone' }))

    expect(forbidden.code).toBe('FORBIDDEN')
    expect(notFound.code).toBe('NOT_FOUND')
    expect(forbidden.title).not.toBe(notFound.title)
  })

  it('falls back to UNKNOWN for non-ServiceError throwables', () => {
    expect(describeError(new Error('boom')).code).toBe('UNKNOWN')
    expect(describeError('boom').code).toBe('UNKNOWN')
    expect(describeError(undefined).serviceError).toBeNull()
  })

  it('accepts per-code copy overrides, as next-intl would supply', () => {
    const result = describeError(new ServiceError({ code: 'FORBIDDEN', message: 'nope' }), {
      FORBIDDEN: { title: '无权访问' },
    })
    expect(result.title).toBe('无权访问')
    // Untouched fields keep their defaults.
    expect(result.retryable).toBe(false)
  })
})

describe('ErrorState', () => {
  it('offers retry only for retryable codes', () => {
    const onRetry = vi.fn()
    const { rerender } = render(
      <ErrorState
        error={new ServiceError({ code: 'PROVIDER_UNAVAILABLE', message: 'down' })}
        onRetry={onRetry}
      />,
    )
    expect(screen.getByRole('button', { name: /try again/i })).toBeDefined()

    rerender(
      <ErrorState
        error={new ServiceError({ code: 'FORBIDDEN', message: 'nope' })}
        onRetry={onRetry}
      />,
    )
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it('hides raw provider messages unless explicitly asked', () => {
    const error = new ServiceError({
      code: 'UNKNOWN',
      message: 'PostgrestError: relation "users" does not exist',
      provider: 'supabase',
    })

    const { rerender } = render(<ErrorState error={error} />)
    expect(screen.queryByText(/PostgrestError/)).toBeNull()

    rerender(<ErrorState error={error} showDetails />)
    expect(screen.getByText(/PostgrestError/)).toBeDefined()
  })

  it('renders identical copy regardless of which provider threw', () => {
    const fromSupabase = new ServiceError({
      code: 'NOT_FOUND',
      message: 'PGRST116',
      provider: 'supabase',
    })
    const fromSpring = new ServiceError({
      code: 'NOT_FOUND',
      message: '404 Not Found',
      provider: 'selfhosted',
    })

    const { container: a } = render(<ErrorState error={fromSupabase} />)
    const { container: b } = render(<ErrorState error={fromSpring} />)
    expect(a.textContent).toBe(b.textContent)
  })
})
