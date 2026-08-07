import {
  ServiceError,
  isServiceError,
  type RequestContext,
  type ServiceProvider,
} from '@aikitr/api-client'
import { SYSTEM_ROLES, type PermissionKey, type Session, type SystemRoleName } from '@aikitr/types'

import { can, roleAtLeast } from './permissions'

/**
 * Server-side session helpers.
 *
 * No `'use client'`, no React, and deliberately no `next/headers` import: this
 * module must stay usable from a Next.js server component, a route handler, a
 * background job and a plain Node script. The caller supplies the services
 * instance and, where relevant, the access token it extracted from the request.
 *
 * ### Why the services instance is a parameter
 *
 * A module-level singleton on the server is shared by every concurrent
 * request. Caching an authenticated client there is a session-leak bug that
 * only shows up under load, which is the worst kind. Passing the instance in
 * makes the request scope explicit.
 */

export interface ServerSessionOptions {
  /** Bearer token lifted from a cookie or the Authorization header. */
  accessToken?: string
  signal?: AbortSignal
  tenantId?: string
}

function toContext(options: ServerSessionOptions = {}): RequestContext | undefined {
  const context: RequestContext = {}
  if (options.accessToken) context.accessToken = options.accessToken
  if (options.signal) context.signal = options.signal
  if (options.tenantId) context.tenantId = options.tenantId
  return Object.keys(context).length > 0 ? context : undefined
}

/**
 * Read the session, or `null`.
 *
 * Never throws for "signed out" — an expired token on a public marketing page
 * is not an error, and forcing every caller into a try/catch to express that
 * would be noise.
 */
export async function getServerSession(
  services: ServiceProvider,
  options: ServerSessionOptions = {}
): Promise<Session | null> {
  try {
    return await services.auth.getSession(toContext(options))
  } catch (caught) {
    if (isServiceError(caught) && caught.code === 'UNAUTHENTICATED') return null
    throw caught
  }
}

/**
 * Read the session, or throw `UNAUTHENTICATED`.
 *
 * For pages and route handlers that have no signed-out rendering at all —
 * catch it in the layout and redirect.
 */
export async function requireServerSession(
  services: ServiceProvider,
  options: ServerSessionOptions = {}
): Promise<Session> {
  const session = await getServerSession(services, options)
  if (!session) throw ServiceError.unauthenticated('This page requires a signed-in user.')
  return session
}

export interface RequireAccessOptions extends ServerSessionOptions {
  permission?: PermissionKey
  minimumRole?: SystemRoleName
  /** Override how the role is derived; mirrors `AuthProvider.resolveRole`. */
  resolveRole?: (session: Session) => SystemRoleName | null
}

/**
 * Derive the caller's role from `session.user.metadata.role`.
 *
 * The Spring adapter copies the gateway's `attributes` bag into `metadata`
 * (see `mapUserDTO`), so this is the one place the convention is spelled out.
 * It is exported because server components need the same answer the client
 * gets from `useAuth().role` — duplicating the probe in each app is how the
 * two drift apart.
 *
 * Unknown or missing values yield `null`, and every permission helper treats
 * `null` as "no access", so a misconfigured backend fails closed.
 */
export function resolveSessionRole(session: Session): SystemRoleName | null {
  const raw = session.user.metadata['role']
  return typeof raw === 'string' && (SYSTEM_ROLES as readonly string[]).includes(raw)
    ? (raw as SystemRoleName)
    : null
}

/**
 * Session + authorisation in one call.
 *
 * Throws `UNAUTHENTICATED` when signed out and `FORBIDDEN` when signed in but
 * not permitted — a distinction the UI needs, because one means "log in" and
 * the other means "ask an admin".
 */
export async function requireAccess(
  services: ServiceProvider,
  options: RequireAccessOptions = {}
): Promise<Session> {
  const session = await requireServerSession(services, options)
  const resolve = options.resolveRole ?? resolveSessionRole
  const role = resolve(session)

  if (options.minimumRole && !roleAtLeast(role, options.minimumRole)) {
    throw ServiceError.forbidden(
      `This action requires the "${options.minimumRole}" role or higher.`
    )
  }

  if (options.permission && !can(role, options.permission)) {
    throw ServiceError.forbidden(`Missing permission "${options.permission}".`)
  }

  return session
}
