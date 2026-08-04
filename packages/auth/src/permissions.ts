import type { PermissionKey, SystemRoleName } from '@aikitr/types'

/**
 * The client-side permission model.
 *
 * ## What this is not
 *
 * It is **not** security. Every rule here is re-evaluated by the backend —
 * Postgres RLS on Supabase, `@PreAuthorize` on Spring. A determined user can
 * edit this in devtools and see an "Delete" button appear; they still cannot
 * delete anything.
 *
 * What it *is*: a way to avoid rendering affordances that will fail. Showing a
 * button that always returns 403 is worse UX than not showing it, and reading
 * the rules from one table beats scattering `user.role === 'admin'` across
 * forty components.
 *
 * The matrix is intentionally duplicated from the backend rather than fetched:
 * a network round-trip before the first paint would make the whole shell wait
 * on permissions. Keep it in sync via the contract tests, not by hoping.
 */

const ALL: PermissionKey[] = [
  'user:create',
  'user:read',
  'user:update',
  'user:delete',
  'user:manage',
  'tenant:create',
  'tenant:read',
  'tenant:update',
  'tenant:delete',
  'tenant:manage',
  'order:create',
  'order:read',
  'order:update',
  'order:delete',
  'order:manage',
  'billing:create',
  'billing:read',
  'billing:update',
  'billing:delete',
  'billing:manage',
  'storage:create',
  'storage:read',
  'storage:update',
  'storage:delete',
  'storage:manage',
  'notification:create',
  'notification:read',
  'notification:update',
  'notification:delete',
  'notification:manage',
  'settings:create',
  'settings:read',
  'settings:update',
  'settings:delete',
  'settings:manage',
  'audit_log:read',
  'audit_log:manage',
]

const ADMIN: PermissionKey[] = [
  'user:create',
  'user:read',
  'user:update',
  'user:delete',
  'tenant:read',
  'tenant:update',
  'order:create',
  'order:read',
  'order:update',
  'order:delete',
  'billing:read',
  'storage:create',
  'storage:read',
  'storage:update',
  'storage:delete',
  'notification:create',
  'notification:read',
  'notification:update',
  'settings:read',
  'settings:update',
  'audit_log:read',
]

const MEMBER: PermissionKey[] = [
  'user:read',
  'tenant:read',
  'order:create',
  'order:read',
  'order:update',
  'storage:create',
  'storage:read',
  'storage:update',
  'notification:read',
  'notification:update',
  'settings:read',
]

const VIEWER: PermissionKey[] = [
  'user:read',
  'tenant:read',
  'order:read',
  'storage:read',
  'notification:read',
  'settings:read',
]

export const ROLE_PERMISSIONS: Record<SystemRoleName, readonly PermissionKey[]> = {
  owner: ALL,
  admin: ADMIN,
  member: MEMBER,
  viewer: VIEWER,
}

/** Ordered weakest → strongest. Used by `roleAtLeast`. */
export const ROLE_RANK: Record<SystemRoleName, number> = {
  viewer: 0,
  member: 1,
  admin: 2,
  owner: 3,
}

export function permissionsForRole(role: SystemRoleName | null | undefined): readonly PermissionKey[] {
  if (!role) return []
  return ROLE_PERMISSIONS[role] ?? []
}

export function can(
  role: SystemRoleName | null | undefined,
  permission: PermissionKey,
  /** Extra grants from a custom role, merged on top of the system role. */
  extra: readonly PermissionKey[] = []
): boolean {
  if (extra.includes(permission)) return true
  const granted = permissionsForRole(role)
  if (granted.includes(permission)) return true

  // `resource:manage` implies every action on that resource.
  const resource = permission.slice(0, permission.indexOf(':'))
  return granted.includes(`${resource}:manage` as PermissionKey)
}

export function canAll(
  role: SystemRoleName | null | undefined,
  permissions: readonly PermissionKey[],
  extra: readonly PermissionKey[] = []
): boolean {
  return permissions.every((permission) => can(role, permission, extra))
}

export function canAny(
  role: SystemRoleName | null | undefined,
  permissions: readonly PermissionKey[],
  extra: readonly PermissionKey[] = []
): boolean {
  return permissions.some((permission) => can(role, permission, extra))
}

/**
 * `roleAtLeast(role, 'admin')` — for coarse checks like "can see the admin app".
 *
 * Prefer `can()` for anything finer. Rank comparisons harden the assumption
 * that roles are a straight line, which stops being true the moment a custom
 * role appears.
 */
export function roleAtLeast(
  role: SystemRoleName | null | undefined,
  minimum: SystemRoleName
): boolean {
  if (!role) return false
  return (ROLE_RANK[role] ?? -1) >= ROLE_RANK[minimum]
}
