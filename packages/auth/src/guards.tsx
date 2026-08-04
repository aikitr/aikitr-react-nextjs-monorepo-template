'use client'

import { useEffect, type ReactNode } from 'react'

import type { PermissionKey, SystemRoleName } from '@aikitr/types'

import { useAuth } from './auth-context'

export interface GuardProps {
  children: ReactNode
  /** Rendered while the session is still being resolved. */
  loading?: ReactNode
  /** Rendered when access is denied. Defaults to nothing. */
  fallback?: ReactNode
}

/**
 * Render `children` only for a signed-in user.
 *
 * A guard, not a security boundary. It stops the UI from rendering a page that
 * has no data to show; the API refuses the request regardless of what the
 * browser decided to paint.
 */
export function RequireAuth({
  children,
  loading = null,
  fallback = null,
  onDenied,
}: GuardProps & { onDenied?: () => void }): ReactNode {
  const { isLoading, isAuthenticated } = useAuth()

  useEffect(() => {
    if (!isLoading && !isAuthenticated) onDenied?.()
  }, [isLoading, isAuthenticated, onDenied])

  if (isLoading) return loading
  if (!isAuthenticated) return fallback
  return children
}

export interface RequirePermissionProps extends GuardProps {
  /** A single permission, or several. */
  permission: PermissionKey | readonly PermissionKey[]
  /** With multiple permissions: require all of them (default) or any one. */
  mode?: 'all' | 'any'
}

export function RequirePermission({
  permission,
  mode = 'all',
  children,
  loading = null,
  fallback = null,
}: RequirePermissionProps): ReactNode {
  const auth = useAuth()

  if (auth.isLoading) return loading

  const list = Array.isArray(permission)
    ? (permission as readonly PermissionKey[])
    : [permission as PermissionKey]

  const allowed = mode === 'any' ? auth.canAny(list) : auth.canAll(list)
  return allowed ? children : fallback
}

export interface RequireRoleProps extends GuardProps {
  /** Minimum role on the `viewer < member < admin < owner` ladder. */
  minimum: SystemRoleName
}

export function RequireRole({
  minimum,
  children,
  loading = null,
  fallback = null,
}: RequireRoleProps): ReactNode {
  const auth = useAuth()
  if (auth.isLoading) return loading
  return auth.roleAtLeast(minimum) ? children : fallback
}

/**
 * Render-prop escape hatch, for when the denied branch needs the reason.
 *
 * ```tsx
 * <Authorized permission="billing:update">
 *   {(allowed) => <Button disabled={!allowed}>Change plan</Button>}
 * </Authorized>
 * ```
 *
 * Disabling beats hiding when the user should know the capability exists.
 */
export function Authorized({
  permission,
  children,
}: {
  permission: PermissionKey
  children: (allowed: boolean) => ReactNode
}): ReactNode {
  return children(useAuth().can(permission))
}
