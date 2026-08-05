import type {
  CreateUserInput,
  Paginated,
  UpdateProfileInput,
  UserListQuery,
  UUID,
} from '@aikitr/types'

import type { AppUser } from '../app-user'
import type { RequestContext } from '../context'

/**
 * User capability.
 *
 * `TUser` is the backend-native user shape; the default resolves through
 * `AppUserRegistry` (see `app-user.ts`).
 *
 * Note there is deliberately **one** user type here, not a `User`/`UserProfile`
 * pair. That split was an artefact of the old shared model — in practice every
 * adapter returns the same row from `list()` and `getProfile()` (Supabase maps
 * both through `mapProfileRow`, Spring returns the same `UserDTO`), so the
 * contract was advertising a distinction no backend actually made. A provider
 * whose list rows are genuinely thinner should model that in its own type, not
 * force the shape on everyone else.
 */
export interface UserService<TUser = AppUser> {
  /** Profile of `userId`, or of the signed-in user when omitted. */
  getProfile: (userId?: UUID, context?: RequestContext) => Promise<TUser>

  updateProfile: (input: UpdateProfileInput, context?: RequestContext) => Promise<TUser>

  getById: (id: UUID, context?: RequestContext) => Promise<TUser>

  /** Throws `NOT_FOUND` rather than returning null: absence is exceptional here. */
  list: (query?: UserListQuery, context?: RequestContext) => Promise<Paginated<TUser>>

  create: (input: CreateUserInput, context?: RequestContext) => Promise<TUser>

  /** Soft delete. Providers that only support hard deletes document that. */
  remove: (id: UUID, context?: RequestContext) => Promise<void>
}
