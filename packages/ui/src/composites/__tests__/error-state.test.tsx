import { ServiceError, SERVICE_ERROR_CODES } from '@aikitr/errors'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_ERROR_PRESENTATION, describeError, ErrorState } from '../error-state'

describe('DEFAULT_ERROR_PRESENTATION', () => {
  it('covers every code in the shared vocabulary', () => {
    // A missing entry would blow up at runtime with "Cannot read properties of
    // undefined", not at compile time, because the lookup is a plain index.
    for (const code of SERVICE_ERROR_CODES) {
      const presentation = DEFAULT_ERROR_PRESENTATION[code]
      expect(presentation, `missing presentation for ${code}`).toBeDefined()
      expect(presentation.title).toBeTruthy()
      expect(presentation.description).toBeTruthy()
      expect(typeof presentation.retryable).toBe('boolean')
    }
  })

  it('never offers retry for failures that retrying cannot fix', () => {
    expect(DEFAULT_ERROR_PRESENTATION.UNAUTHENTICATED.retryable).toBe(false)
    expect(DEFAULT_ERROR_PRESENTATION.FORBIDDEN.retryable).toBe(false)
    expect(DEFAULT_ERROR_PRESENTATION.NOT_FOUND.retryable).toBe(false)
    expect(DEFAULT_ERROR_PRESENTATION.VALIDATION_FAILED.retryable).toBe(false)
    expect(DEFAULT_ERROR_PRESENTATION.QUOTA_EXCEEDED.retryable).toBe(false)
    expect(DEFAULT_ERROR_PRESENTATION.NOT_IMPLEMENTED.retryable).toBe(false)
  })
})

describe('describeError', () => {
  it('branches on the ServiceError code', () => {
    const described = describeError(ServiceError.forbidden())
    expect(described.code).toBe('FORBIDDEN')
    expect(described.title).toBe(DEFAULT_ERROR_PRESENTATION.FORBIDDEN.title)
    expect(described.serviceError).toBeInstanceOf(ServiceError)
  })

  it('falls back to UNKNOWN for anything that is not a ServiceError', () => {
    for (const thrown of [new Error('plain'), 'a string', null, undefined, { code: 'FORBIDDEN' }]) {
      const described = describeError(thrown)
      expect(described.code).toBe('UNKNOWN')
      expect(described.serviceError).toBeNull()
    }
  })

  it('applies per-code overrides on top of the defaults, leaving other keys intact', () => {
    const described = describeError(ServiceError.notFound('User'), {
      NOT_FOUND: { title: '找不到用户' },
    })
    expect(described.title).toBe('找不到用户')
    // Not overridden — must still come from the default table.
    expect(described.description).toBe(DEFAULT_ERROR_PRESENTATION.NOT_FOUND.description)
    expect(described.retryable).toBe(false)
  })

  it('ignores overrides aimed at a different code', () => {
    const described = describeError(ServiceError.cancelled(), { FORBIDDEN: { title: 'nope' } })
    expect(described.title).toBe(DEFAULT_ERROR_PRESENTATION.CANCELLED.title)
  })
})

describe('<ErrorState />', () => {
  it('renders as an alert with the copy for the code', () => {
    render(<ErrorState error={ServiceError.unauthenticated()} />)

    const alert = screen.getByRole('alert')
    expect(alert).toBeTruthy()
    expect(screen.getByText('Sign in required')).toBeTruthy()
  })

  it('shows a retry button only when the failure is retryable AND a handler was given', async () => {
    const onRetry = vi.fn()

    const { rerender } = render(
      <ErrorState error={ServiceError.forbidden()} onRetry={onRetry} />
    )
    // FORBIDDEN is not retryable — retrying would just fail again.
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()

    rerender(<ErrorState error={new ServiceError({ code: 'RATE_LIMITED', message: 'slow' })} />)
    // Retryable, but nothing to call.
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()

    rerender(
      <ErrorState
        error={new ServiceError({ code: 'RATE_LIMITED', message: 'slow' })}
        onRetry={onRetry}
      />
    )
    const button = screen.getByRole('button', { name: /try again/i })
    await userEvent.click(button)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('hides the raw provider message by default and reveals it with showDetails', () => {
    const error = new ServiceError({
      code: 'PROVIDER_UNAVAILABLE',
      message: 'connect ECONNREFUSED 10.0.0.7:8080',
      requestId: 'req-99',
    })

    const { rerender } = render(<ErrorState error={error} />)
    // Leaking an internal IP to end users is exactly what the default prevents.
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull()

    rerender(<ErrorState error={error} showDetails />)
    expect(screen.getByText(/ECONNREFUSED/)).toBeTruthy()
    expect(screen.getByText(/req-99/)).toBeTruthy()
  })

  it('renders a secondary action even when the error is not retryable', () => {
    render(
      <ErrorState error={ServiceError.unauthenticated()} action={<button>Sign in</button>} />
    )
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  })

  it('honours a custom retry label', () => {
    render(
      <ErrorState
        error={new ServiceError({ code: 'UNKNOWN', message: 'x' })}
        onRetry={vi.fn()}
        retryLabel="重试"
      />
    )
    expect(screen.getByRole('button', { name: '重试' })).toBeTruthy()
  })
})
