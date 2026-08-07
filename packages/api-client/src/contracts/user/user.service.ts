import type {
  CreateUserInput,
  Paginated,
  UpdateProfileInput,
  UserListQuery,
  UserProfile,
  UUID,
} from '@aikitr/types'

import type { RequestContext } from '../context'

/**
 * User capability.
 *
 * Every method returns the domain `UserProfile`. The Spring adapter receives
 * a `UserDTO` and maps it at the boundary, which is what keeps `attributes`
 * vs `metadata` — and every other wire-format quirk — out of the UI.
 *
 * Note there is deliberately **one** user type here, not a `User`/`UserProfile`
 * pair. In practice `list()` and `getProfile()` return the same row from the
 * same table, so advertising a distinction the backend does not make only
 * bought casts at call sites.
 */
export interface UserService {
  /** Profile of `userId`, or of the signed-in user when omitted. */
  getProfile: (userId?: UUID, context?: RequestContext) => Promise<UserProfile>

  updateProfile: (input: UpdateProfileInput, context?: RequestContext) => Promise<UserProfile>

  getById: (id: UUID, context?: RequestContext) => Promise<UserProfile>

  /** Throws `NOT_FOUND` rather than returning null: absence is exceptional here. */
  list: (query?: UserListQuery, context?: RequestContext) => Promise<Paginated<UserProfile>>

  create: (input: CreateUserInput, context?: RequestContext) => Promise<UserProfile>

  /** Soft delete. A backend that only supports hard deletes documents that. */
  remove: (id: UUID, context?: RequestContext) => Promise<void>
}
