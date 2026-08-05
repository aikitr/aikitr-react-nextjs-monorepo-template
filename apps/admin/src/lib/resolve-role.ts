import type { AppSession } from '@aikitr/auth'
import { SYSTEM_ROLES, type SystemRoleName } from '@aikitr/types'

/**
 * Where *this app* finds the caller's role.
 *
 * `@aikitr/auth` ships a default that probes `user.metadata.role`, which is the
 * Supabase/mock convention. Spring Boot does not follow it: `UserDTO` has no
 * `metadata` field at all, it carries an open-ended `attributes` bag instead.
 * With the default reader this console would resolve `role === null` for every
 * signed-in operator and deny every permission check — a total RBAC outage that
 * no type error would have caught, because the default probe is deliberately
 * structural.
 *
 * So the admin app states its own rule. This is the intended shape of the
 * architecture: the role convention is a backend-specific fact, and the place
 * that knows which backend is in play is the app, not the shared auth package.
 * Forcing every provider to synthesise an agreed `metadata.role` is exactly the
 * "one true user model" coupling this codebase refuses.
 *
 * Note the signature: `AppSession` resolves through the `AppUserRegistry`
 * augmentation in `./services` to `Session<UserDTO>`. That makes this function
 * a compile-time canary — if the augmentation is ever dropped, `AppUser` falls
 * back to the shared `User`, `user.attributes` stops existing, and this file
 * fails to build instead of silently reverting to a broken default.
 */
export function resolveAdminRole(session: AppSession | null): SystemRoleName | null {
  const raw = session?.user.attributes?.['role']
  if (typeof raw !== 'string') return null
  return (SYSTEM_ROLES as readonly string[]).includes(raw) ? (raw as SystemRoleName) : null
}
