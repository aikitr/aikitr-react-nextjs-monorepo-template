'use client'

import { isServiceError, type ServiceError, type ServiceErrorCode } from '@aikitr/errors'
import {
  AlertTriangle,
  Ban,
  CloudOff,
  Construction,
  Gauge,
  KeyRound,
  RefreshCw,
  SearchX,
  ShieldAlert,
} from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/cn'
import { Button } from '../primitives/button'

/**
 * The payoff of the shared error vocabulary.
 *
 * This component branches on `ServiceError.code` — never on an HTTP status or
 * a gateway-specific `ProblemDetail.type` URI. Change how the Spring gateway
 * reports a failure and only the adapter's `toServiceError` moves; this file
 * does not.
 */

export interface ErrorPresentation {
  title: string
  description: string
  icon: React.ComponentType<{ className?: string }>
  /** Whether offering a retry button makes sense for this class of failure. */
  retryable: boolean
}

export const DEFAULT_ERROR_PRESENTATION: Record<ServiceErrorCode, ErrorPresentation> = {
  UNAUTHENTICATED: {
    title: 'Sign in required',
    description: 'Your session has expired. Sign in again to continue.',
    icon: KeyRound,
    retryable: false,
  },
  FORBIDDEN: {
    title: 'Not allowed',
    description: 'You do not have permission to perform this action.',
    icon: ShieldAlert,
    retryable: false,
  },
  NOT_FOUND: {
    title: 'Not found',
    description: 'The item you are looking for does not exist or was removed.',
    icon: SearchX,
    retryable: false,
  },
  CONFLICT: {
    title: 'Conflict',
    description: 'Someone else changed this record. Reload and try again.',
    icon: AlertTriangle,
    retryable: true,
  },
  VALIDATION_FAILED: {
    title: 'Check your input',
    description: 'Some fields are invalid. Correct them and submit again.',
    icon: AlertTriangle,
    retryable: false,
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    description: 'Slow down for a moment, then try again.',
    icon: Gauge,
    retryable: true,
  },
  QUOTA_EXCEEDED: {
    title: 'Quota exceeded',
    description: 'This workspace reached its plan limit. Upgrade to continue.',
    icon: Ban,
    retryable: false,
  },
  PROVIDER_UNAVAILABLE: {
    title: 'Service unavailable',
    description: 'We could not reach the backend. This is usually temporary.',
    icon: CloudOff,
    retryable: true,
  },
  NOT_IMPLEMENTED: {
    title: 'Not available here',
    description: 'The active backend does not support this feature yet.',
    icon: Construction,
    retryable: false,
  },
  CANCELLED: {
    title: 'Cancelled',
    description: 'The request was cancelled before it finished.',
    icon: RefreshCw,
    retryable: true,
  },
  UNKNOWN: {
    title: 'Something went wrong',
    description: 'An unexpected error occurred. Try again in a moment.',
    icon: AlertTriangle,
    retryable: true,
  },
}

/** Resolve any thrown value to a presentable shape. */
export function describeError(
  error: unknown,
  overrides?: Partial<Record<ServiceErrorCode, Partial<ErrorPresentation>>>
): ErrorPresentation & { code: ServiceErrorCode; serviceError: ServiceError | null } {
  const serviceError = isServiceError(error) ? error : null
  const code: ServiceErrorCode = serviceError?.code ?? 'UNKNOWN'
  const base = DEFAULT_ERROR_PRESENTATION[code]
  return { ...base, ...overrides?.[code], code, serviceError }
}

export interface ErrorStateProps extends Omit<React.ComponentPropsWithoutRef<'div'>, 'title'> {
  error: unknown
  onRetry?: () => void
  retryLabel?: string
  /** Secondary action, e.g. "Sign in" for UNAUTHENTICATED. */
  action?: React.ReactNode
  /** Per-code copy overrides, typically produced by next-intl translations. */
  overrides?: Partial<Record<ServiceErrorCode, Partial<ErrorPresentation>>>
  /**
   * Show the raw provider message. Off by default — provider messages leak
   * implementation details and are rarely useful to end users.
   */
  showDetails?: boolean
}

export function ErrorState({
  error,
  onRetry,
  retryLabel = 'Try again',
  action,
  overrides,
  showDetails = false,
  className,
  ...props
}: ErrorStateProps) {
  const {
    title,
    description,
    icon: Icon,
    retryable,
    serviceError,
  } = describeError(error, overrides)
  const rawMessage = serviceError?.message ?? (error instanceof Error ? error.message : null)

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border p-8 text-center',
        className
      )}
      {...props}
    >
      <Icon className="size-8 text-muted-foreground" aria-hidden="true" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      </div>
      {showDetails && rawMessage ? (
        <pre className="max-w-full overflow-x-auto rounded bg-muted px-3 py-2 text-left text-xs text-muted-foreground">
          {rawMessage}
          {serviceError?.requestId ? `\nrequest-id: ${serviceError.requestId}` : ''}
        </pre>
      ) : null}
      {(onRetry && retryable) || action ? (
        <div className="flex items-center gap-2">
          {onRetry && retryable ? (
            <Button variant="outline" size="sm" onClick={onRetry} leftIcon={<RefreshCw />}>
              {retryLabel}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  )
}
